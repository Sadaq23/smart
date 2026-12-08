import { logEvent } from '../../core/logger/logger';
import { addMoney, formatMoney, subtractMoney } from '../../core/money/money';
import { compressText, decompressText } from '../../core/storage/compress';
import { getDb, sanitizeTx, type CompactTx } from '../../core/storage/db';
import { getCategoryLabel } from '../01-quick-entry/categories';

type TupleRow = [number, 0 | 1, number, number, 0 | 1, string?];

interface BackupPayload {
  v: 1;
  exportedAt: number;
  meta: Record<string, unknown>;
  txs: TupleRow[];
}

const MAGIC = [0x53, 0x4c, 0x42, 0x4b]; // "SLBK"
const FLAG_PLAIN = 0x00;
const FLAG_ENCRYPTED = 0x01;
const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const PBKDF2_ITERS = 120000;

async function deriveAesKey(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const pinBytes = new Uint8Array(new TextEncoder().encode(pin));
  const keyMat = await crypto.subtle.importKey('raw', pinBytes, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERS, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

export async function exportBackupBytes(pin?: string, dbName?: string): Promise<Uint8Array> {
  const cleanPin = pin?.trim() ?? '';
  if (cleanPin.length > 0 && cleanPin.length < 4) {
    throw new Error('ERR_BACKUP_PIN_SHORT');
  }

  const db = await getDb(dbName);
  let payload: BackupPayload;
  try {
    const allTxs = await db.getAll('txs');
    const meta: Record<string, unknown> = {};
    for (const key of ['active_bucket', 'budget_0', 'budget_1']) {
      const val = await db.get('meta', key);
      if (val !== undefined) meta[key] = val;
    }

    const tuples: TupleRow[] = allTxs.map((tx) =>
      tx.n ? [tx.t, tx.k, tx.c, tx.a, tx.b, tx.n] : [tx.t, tx.k, tx.c, tx.a, tx.b]
    );
    payload = { v: 1, exportedAt: Math.floor(Date.now() / 1000), meta, txs: tuples };
  } finally {
    db.close();
  }

  const gz = await compressText(JSON.stringify(payload));

  if (!cleanPin) {
    const out = new Uint8Array(5 + gz.length);
    out.set(MAGIC, 0);
    out[4] = FLAG_PLAIN;
    out.set(gz, 5);
    logEvent('INFO', 'SLICE4_EXPORT_PLAIN', `bytes=${out.length}`);
    return out;
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(cleanPin, salt, 'encrypt');
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new Uint8Array(gz)
  );
  const cipher = new Uint8Array(cipherBuf);

  const out = new Uint8Array(5 + 16 + 12 + cipher.length);
  out.set(MAGIC, 0);
  out[4] = FLAG_ENCRYPTED;
  out.set(salt, 5);
  out.set(iv, 21);
  out.set(cipher, 33);
  logEvent('INFO', 'SLICE4_EXPORT_ENC', `bytes=${out.length}`);
  return out;
}

function parseAndValidatePayload(jsonText: string): {
  meta: Record<string, unknown>;
  txs: CompactTx[];
} {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('ERR_BACKUP_CORRUPT');
  }
  if (typeof raw !== 'object' || raw === null) throw new Error('ERR_BACKUP_CORRUPT');
  const obj = raw as Record<string, unknown>;
  if (obj.v !== 1 || !Array.isArray(obj.txs)) throw new Error('ERR_BACKUP_CORRUPT');

  const cleanTxs: CompactTx[] = obj.txs.map((row) => {
    if (!Array.isArray(row) || row.length < 5) throw new Error('ERR_BACKUP_CORRUPT');
    return sanitizeTx({
      t: Number(row[0]),
      k: row[1] as 0 | 1,
      c: Number(row[2]),
      a: Number(row[3]),
      b: row[4] as 0 | 1,
      n: typeof row[5] === 'string' ? row[5] : undefined,
    });
  });

  const cleanMeta: Record<string, unknown> = {};
  if (typeof obj.meta === 'object' && obj.meta !== null) {
    const m = obj.meta as Record<string, unknown>;
    for (const key of ['active_bucket', 'budget_0', 'budget_1']) {
      if (key in m) cleanMeta[key] = m[key];
    }
  }

  return { meta: cleanMeta, txs: cleanTxs };
}

export async function restoreBackupBytes(
  fileBytes: Uint8Array,
  pin?: string,
  dbName?: string
): Promise<number> {
  if (fileBytes.byteLength < 6 || fileBytes.byteLength > MAX_BACKUP_BYTES) {
    throw new Error('ERR_BACKUP_INVALID_FILE');
  }
  for (let i = 0; i < 4; i++) {
    if (fileBytes[i] !== MAGIC[i]) throw new Error('ERR_BACKUP_INVALID_FILE');
  }

  const flag = fileBytes[4];
  let gzBytes: Uint8Array;

  if (flag === FLAG_PLAIN) {
    gzBytes = fileBytes.slice(5);
  } else if (flag === FLAG_ENCRYPTED) {
    if (fileBytes.byteLength < 34) throw new Error('ERR_BACKUP_INVALID_FILE');
    const cleanPin = pin?.trim() ?? '';
    if (!cleanPin) throw new Error('ERR_BACKUP_PIN_REQUIRED');

    const salt = new Uint8Array(fileBytes.slice(5, 21));
    const iv = new Uint8Array(fileBytes.slice(21, 33));
    const cipher = new Uint8Array(fileBytes.slice(33));
    try {
      const key = await deriveAesKey(cleanPin, salt, 'decrypt');
      const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
      gzBytes = new Uint8Array(plainBuf);
    } catch {
      throw new Error('ERR_BACKUP_WRONG_PIN');
    }
  } else {
    throw new Error('ERR_BACKUP_INVALID_FILE');
  }

  const jsonText = await decompressText(gzBytes);
  const { meta, txs } = parseAndValidatePayload(jsonText);

  const db = await getDb(dbName);
  try {
    const tx = db.transaction(['txs', 'meta'], 'readwrite');
    await tx.objectStore('txs').clear();
    await tx.objectStore('meta').clear();

    for (const row of txs) {
      await tx.objectStore('txs').add(row);
    }
    for (const [k, v] of Object.entries(meta)) {
      await tx.objectStore('meta').put(v, k);
    }
    await tx.done;
    logEvent('INFO', 'SLICE4_RESTORE_OK', `count=${txs.length}`);
    return txs.length;
  } finally {
    db.close();
  }
}

export async function buildTextSummary(bucket: 0 | 1, dbName?: string): Promise<string> {
  const db = await getDb(dbName);
  try {
    const all = await db.getAllFromIndex('txs', 'by-time');
    const rows = all
      .filter((tx) => tx.b === bucket)
      .sort((a, b) => a.t - b.t);

    let totalIn = 0;
    let totalOut = 0;
    for (const r of rows) {
      if (r.k === 1) totalIn = addMoney(totalIn, r.a);
      else totalOut = addMoney(totalOut, r.a);
    }
    const balance = subtractMoney(totalIn, totalOut);
    const label = bucket === 0 ? 'BUSINESS / SHOP' : 'PERSONAL / HOME';

    const recentLines = rows
      .slice(-15)
      .reverse()
      .map((r) => {
        const d = new Date(r.t * 1000).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        const sign = r.k === 1 ? '+' : '-';
        const note = r.n ? ` (${r.n})` : '';
        return `${d}: ${sign}${formatMoney(r.a, 'KES')} - ${getCategoryLabel(r.c)}${note}`;
      });

    return [
      `SMART LEDGER (${label})`,
      `Total In: ${formatMoney(totalIn, 'KES')}`,
      `Total Out: ${formatMoney(totalOut, 'KES')}`,
      `Balance Left: ${formatMoney(balance, 'KES')}`,
      '',
      'Recent Entries:',
      ...(recentLines.length > 0 ? recentLines : ['(No entries yet)']),
    ].join('\n');
  } finally {
    db.close();
  }
}
