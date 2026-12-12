import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, it, expect } from 'vitest';
import { getDb, sanitizeTx, type CompactTx } from './db';

describe('indexeddb v2 storage core', () => {
  it('validates, stores, and retrieves v2 transactions', async () => {
    const db = await getDb('test-db-' + Math.random());
    const row: CompactTx = sanitizeTx({
      t: 1733688000, k: 0, c: 2, a: 45000, b: 0, m: 1, n: '  sugar  ', kId: 'key-1',
    });

    const id = await db.add('txs', row);
    const saved = await db.get('txs', id);
    expect(saved?.a).toBe(45000);
    expect(saved?.m).toBe(1);
    expect(saved?.kId).toBe('key-1');
    db.close();
  });

  it('upgrades v1 databases to v2 without losing existing records', async () => {
    const dbName = 'test-migrate-' + Math.random();
    const v1 = await openDB(dbName, 1, {
      upgrade(db) {
        const s = db.createObjectStore('txs', { keyPath: 'id', autoIncrement: true });
        s.createIndex('by-time', 't');
        db.createObjectStore('meta');
      },
    });
    await v1.add('txs', { t: 1733688000, k: 1, c: 11, a: 10000, b: 0 });
    v1.close();

    const v2 = await getDb(dbName);
    const all = await v2.getAll('txs');
    expect(all.length).toBe(1);
    expect(all[0].a).toBe(10000);
    expect(v2.objectStoreNames.contains('customers')).toBe(true);
    expect(v2.objectStoreNames.contains('items')).toBe(true);
    v2.close();
  });

  it('rejects malformed amounts', () => {
    expect(() => sanitizeTx({ t: 1733688000, k: 0, c: 1, a: -100, b: 0 })).toThrow('ERR_TX_AMOUNT');
  });
});
