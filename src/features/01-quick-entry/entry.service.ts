import { toMinorUnits } from '../../core/money/money';
import { getDb, sanitizeTx, type CompactTx } from '../../core/storage/db';
import { logEvent } from '../../core/logger/logger';
import { isValidCategory } from './categories';

export interface QuickEntryInput {
  kind: 0 | 1;
  amountInput: string;
  categoryId: number;
  note?: string;
  bucket?: 0 | 1;
}

export interface SavedEntry extends CompactTx {
  id: number;
}

function cleanNote(raw?: string): string | undefined {
  if (!raw) return undefined;
  const stripped = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 120);
  return stripped.length > 0 ? stripped : undefined;
}

export async function saveQuickEntry(
  input: QuickEntryInput,
  dbName?: string
): Promise<SavedEntry> {
  const bucket = input.bucket ?? 0;
  if (bucket !== 0 && bucket !== 1) {
    throw new Error('ERR_ENTRY_BUCKET');
  }
  if (input.kind !== 0 && input.kind !== 1) {
    throw new Error('ERR_ENTRY_KIND');
  }
  if (!isValidCategory(input.categoryId, input.kind, bucket)) {
    throw new Error('ERR_ENTRY_CATEGORY');
  }

  const amountMinor = toMinorUnits(input.amountInput);
  if (amountMinor <= 0) {
    throw new Error('ERR_ENTRY_POSITIVE_ONLY');
  }

  const cleanTx = sanitizeTx({
    t: Math.floor(Date.now() / 1000),
    k: input.kind,
    c: input.categoryId,
    a: amountMinor,
    b: bucket,
    n: cleanNote(input.note),
  });

  const db = await getDb(dbName);
  try {
    const id = await db.add('txs', cleanTx);
    logEvent('INFO', 'SLICE1_TX_SAVED', `b=${bucket},k=${cleanTx.k},c=${cleanTx.c}`);
    return { ...cleanTx, id };
  } finally {
    db.close();
  }
}

export async function undoQuickEntry(id: number, dbName?: string): Promise<boolean> {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('ERR_ENTRY_ID');
  }

  const db = await getDb(dbName);
  try {
    const existing = await db.get('txs', id);
    if (!existing) return false;
    await db.delete('txs', id);
    logEvent('INFO', 'SLICE1_TX_UNDO', `id=${id}`);
    return true;
  } finally {
    db.close();
  }
}

export async function getTodayEntryCount(
  bucket: 0 | 1 = 0,
  dbName?: string
): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const minEpoch = Math.floor(startOfDay.getTime() / 1000);

  const db = await getDb(dbName);
  try {
    const rows = await db.getAllFromIndex('txs', 'by-time', IDBKeyRange.lowerBound(minEpoch));
    return rows.filter((r) => r.b === bucket).length;
  } finally {
    db.close();
  }
}
