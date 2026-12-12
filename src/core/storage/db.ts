import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

/**
 * Compact on-device transaction record:
 * t = unix sec, k = 0(out)|1(in), c = categoryId, a = minorUnits,
 * b = 0(shop)|1(home), n = note, m = 0(cash)|1(mpesa)|2(deni),
 * d = deletedAt unix sec (7-day trash), kId = idempotency key
 */
export interface CompactTx {
  id?: number;
  t: number;
  k: 0 | 1;
  c: number;
  a: number;
  b: 0 | 1;
  n?: string;
  m?: 0 | 1 | 2;
  d?: number;
  kId?: string;
  cost?: number;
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
  customers: {
    key: number;
    value: { id?: number; name: string; phone?: string; b: 0 | 1; created: number };
  };
  deni_logs: {
    key: number;
    value: { id?: number; cid: number; t: number; k: 0 | 1; a: number; m: 0 | 1; due?: number; n?: string };
    indexes: { 'by-customer': number };
  };
  items: {
    key: number;
    value: { id?: number; name: string; buy: number; sell: number; qty: number; minQty: number };
  };
  mpesa_queue: {
    key: number;
    value: { id?: number; code: string; raw: string; t: number; status: 0 | 1 | 2 };
  };
}

export function sanitizeTx(tx: CompactTx): CompactTx {
  if (!Number.isSafeInteger(tx.t) || tx.t <= 0) throw new Error('ERR_TX_TIME');
  if (tx.k !== 0 && tx.k !== 1) throw new Error('ERR_TX_KIND');
  if (!Number.isSafeInteger(tx.c) || tx.c < 0 || tx.c > 999) throw new Error('ERR_TX_CAT');
  if (!Number.isSafeInteger(tx.a) || tx.a <= 0) throw new Error('ERR_TX_AMOUNT');
  if (tx.b !== 0 && tx.b !== 1) throw new Error('ERR_TX_BUCKET');
  if (tx.m !== undefined && tx.m !== 0 && tx.m !== 1 && tx.m !== 2) throw new Error('ERR_TX_METHOD');
  if (tx.cost !== undefined && (!Number.isSafeInteger(tx.cost) || tx.cost < 0)) throw new Error('ERR_TX_COST');
  if (tx.d !== undefined && (!Number.isSafeInteger(tx.d) || tx.d <= 0)) throw new Error('ERR_TX_DELETED_AT');

  const note = tx.n ? tx.n.trim().slice(0, 120) : undefined;
  const kId = tx.kId ? tx.kId.trim().slice(0, 64) : undefined;
  return { ...tx, n: note, kId };
}

export async function getDb(dbName = 'smart-ledger-v1'): Promise<IDBPDatabase<LedgerDB>> {
  return openDB<LedgerDB>(dbName, 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const txStore = db.createObjectStore('txs', { keyPath: 'id', autoIncrement: true });
        txStore.createIndex('by-time', 't');
        db.createObjectStore('meta');
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains('customers')) {
          db.createObjectStore('customers', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('deni_logs')) {
          const deni = db.createObjectStore('deni_logs', { keyPath: 'id', autoIncrement: true });
          deni.createIndex('by-customer', 'cid');
        }
        if (!db.objectStoreNames.contains('items')) {
          db.createObjectStore('items', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('mpesa_queue')) {
          db.createObjectStore('mpesa_queue', { keyPath: 'id', autoIncrement: true });
        }
      }
    },
  });
}

export async function ensurePersistence(): Promise<boolean> {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : false;
  } catch {
    return false;
  }
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number } | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const est = await navigator.storage.estimate();
    return { usedBytes: est.usage ?? 0, quotaBytes: est.quota ?? 0 };
  } catch {
    return null;
  }
}
