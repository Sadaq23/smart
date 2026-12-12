import { eventBus } from '../../core/events/eventBus';
import { logEvent } from '../../core/logger/logger';
import { toMinorUnits } from '../../core/money/money';
import { getDb, sanitizeTx, type CompactTx } from '../../core/storage/db';
import { isValidCategory } from './categories';

export interface QuickEntryInput {
  kind: 0 | 1;
  amountInput: string;
  categoryId: number;
  note?: string;
  bucket?: 0 | 1;
  method?: 0 | 1 | 2;
  idempotencyKey?: string;
}

export interface SavedEntry extends CompactTx {
  id: number;
}

const TRASH_DAYS_SEC = 7 * 86400;

function cleanNote(raw?: string): string | undefined {
  if (!raw) return undefined;
  const stripped = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 120);
  return stripped.length > 0 ? stripped : undefined;
}

export async function saveQuickEntry(input: QuickEntryInput, dbName?: string): Promise<SavedEntry> {
  const bucket = input.bucket ?? 0;
  const method = input.method ?? 0;
  if (bucket !== 0 && bucket !== 1) throw new Error('ERR_ENTRY_BUCKET');
  if (input.kind !== 0 && input.kind !== 1) throw new Error('ERR_ENTRY_KIND');
  if (!isValidCategory(input.categoryId, input.kind, bucket)) throw new Error('ERR_ENTRY_CATEGORY');

  const amountMinor = toMinorUnits(input.amountInput);
  if (amountMinor <= 0) throw new Error('ERR_ENTRY_POSITIVE_ONLY');

  const cleanTx = sanitizeTx({
    t: Math.floor(Date.now() / 1000),
    k: input.kind,
    c: input.categoryId,
    a: amountMinor,
    b: bucket,
    m: method,
    n: cleanNote(input.note),
    kId: input.idempotencyKey,
  });

  const db = await getDb(dbName);
  try {
    if (cleanTx.kId) {
      const existing = (await db.getAll('txs')).find(
        (x): x is SavedEntry => typeof x.id === 'number' && !x.d && x.kId === cleanTx.kId
      );
      if (existing) return existing;
    }
    const id = await db.add('txs', cleanTx);
    logEvent('INFO', 'SLICE1_TX_SAVED', `b=${bucket},k=${cleanTx.k},m=${method}`);
    eventBus.emit('tx:added', { kind: cleanTx.k, bucket });
    return { ...cleanTx, id };
  } finally {
    db.close();
  }
}

export async function softDeleteEntry(id: number, dbName?: string): Promise<boolean> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('ERR_ENTRY_ID');
  const db = await getDb(dbName);
  try {
    const existing = await db.get('txs', id);
    if (!existing || existing.d) return false;
    existing.d = Math.floor(Date.now() / 1000);
    await db.put('txs', existing);
    logEvent('INFO', 'TX_TRASHED', `id=${id}`);
    eventBus.emit('tx:deleted', { id, bucket: existing.b });
    return true;
  } finally {
    db.close();
  }
}

export const undoQuickEntry = softDeleteEntry;

export async function restoreDeletedEntry(id: number, dbName?: string): Promise<boolean> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('ERR_ENTRY_ID');
  const db = await getDb(dbName);
  try {
    const existing = await db.get('txs', id);
    if (!existing || !existing.d) return false;
    delete existing.d;
    await db.put('txs', existing);
    logEvent('INFO', 'TX_RESTORED', `id=${id}`);
    eventBus.emit('tx:restored', { id, bucket: existing.b });
    return true;
  } finally {
    db.close();
  }
}

export async function getTrashEntries(bucket: 0 | 1, dbName?: string): Promise<SavedEntry[]> {
  const cutoff = Math.floor(Date.now() / 1000) - TRASH_DAYS_SEC;
  const db = await getDb(dbName);
  try {
    const all = await db.getAll('txs');
    return all
      .filter((tx): tx is SavedEntry =>
        typeof tx.id === 'number' && tx.b === bucket && typeof tx.d === 'number' && tx.d >= cutoff
      )
      .sort((a, b) => (b.d ?? 0) - (a.d ?? 0));
  } finally {
    db.close();
  }
}

export async function getTodayEntryCount(bucket: 0 | 1 = 0, dbName?: string): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const minEpoch = Math.floor(startOfDay.getTime() / 1000);
  const db = await getDb(dbName);
  try {
    const rows = await db.getAllFromIndex('txs', 'by-time', IDBKeyRange.lowerBound(minEpoch));
    return rows.filter((r) => r.b === bucket && !r.d).length;
  } finally {
    db.close();
  }
}
