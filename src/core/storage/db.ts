import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface CompactTx {
  id?: number;
  t: number;
  k: 0 | 1;
  c: number;
  a: number;
  b: 0 | 1;
  n?: string;
}

export interface LedgerDB extends DBSchema {
  txs: {
    key: number;
    value: CompactTx;
    indexes: { 'by-time': number };
  };
  meta: {
    key: string;
    value: unknown;
  };
}

export function sanitizeTx(tx: CompactTx): CompactTx {
  if (!Number.isSafeInteger(tx.t) || tx.t <= 0) throw new Error('ERR_TX_TIME');
  if (tx.k !== 0 && tx.k !== 1) throw new Error('ERR_TX_KIND');
  if (!Number.isSafeInteger(tx.c) || tx.c < 0 || tx.c > 999) throw new Error('ERR_TX_CAT');
  if (!Number.isSafeInteger(tx.a) || tx.a <= 0) throw new Error('ERR_TX_AMOUNT');
  if (tx.b !== 0 && tx.b !== 1) throw new Error('ERR_TX_BUCKET');

  const note = tx.n ? tx.n.trim().slice(0, 120) : undefined;
  return { ...tx, n: note };
}

export async function getDb(dbName = 'smart-ledger-v1'): Promise<IDBPDatabase<LedgerDB>> {
  return openDB<LedgerDB>(dbName, 1, {
    upgrade(db) {
      const txStore = db.createObjectStore('txs', {
        keyPath: 'id',
        autoIncrement: true,
      });
      txStore.createIndex('by-time', 't');
      db.createObjectStore('meta');
    },
  });
}

export async function ensurePersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export async function getStorageEstimate(): Promise<{
  usedBytes: number;
  quotaBytes: number;
} | null> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}
