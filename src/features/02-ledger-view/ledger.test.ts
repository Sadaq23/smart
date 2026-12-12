import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getDb } from '../../core/storage/db';
import { getActiveBucket, getLedgerSummary, setActiveBucket } from './ledger.service';

describe('v2 slice 1: ledger view (soft-delete + cash/mpesa split)', () => {
  it('saves and retrieves Business vs Personal mode', async () => {
    const dbName = 'v2-meta-' + Math.random();
    expect(await getActiveBucket(dbName)).toBeNull();
    await setActiveBucket(1, dbName);
    expect(await getActiveBucket(dbName)).toBe(1);
  });

  it('tracks Cash vs M-Pesa balances and ignores soft-deleted rows', async () => {
    const dbName = 'v2-ledger-' + Math.random();
    const db = await getDb(dbName);
    const now = Math.floor(Date.now() / 1000);

    await db.add('txs', { t: now - 120, k: 1, c: 11, a: 100000, b: 0, m: 0 });
    await db.add('txs', { t: now - 60, k: 1, c: 11, a: 50000, b: 0, m: 1 });
    await db.add('txs', { t: now - 30, k: 0, c: 1, a: 20000, b: 0, m: 0, d: now }); // deleted!
    db.close();

    const biz = await getLedgerSummary(0, 'today', dbName, now);
    expect(biz.allTimeBalance).toBe(150000);
    expect(biz.cashBalance).toBe(100000);
    expect(biz.mpesaBalance).toBe(50000);
    expect(biz.rows.length).toBe(2);
  });
});
