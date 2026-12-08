import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getDb } from '../../core/storage/db';
import { getActiveBucket, getLedgerSummary, setActiveBucket } from './ledger.service';

describe('slice 2: ledger view & mode separation', () => {
  it('saves and retrieves Business vs Personal choice', async () => {
    const dbName = 'slice2-meta-' + Math.random();
    expect(await getActiveBucket(dbName)).toBeNull();
    await setActiveBucket(1, dbName);
    expect(await getActiveBucket(dbName)).toBe(1);
  });

  it('computes exact running balance and isolates Business from Personal', async () => {
    const dbName = 'slice2-ledger-' + Math.random();
    const db = await getDb(dbName);
    const now = Math.floor(Date.now() / 1000);

    // Business entries: +1000, -350 => balance 650 (65000 minor)
    await db.add('txs', { t: now - 120, k: 1, c: 11, a: 100000, b: 0, n: 'sales' });
    await db.add('txs', { t: now - 60, k: 0, c: 1, a: 35000, b: 0, n: 'stock' });
    // Personal entry (must not affect Business balance)
    await db.add('txs', { t: now - 30, k: 0, c: 21, a: 90000, b: 1, n: 'home food' });
    db.close();

    const biz = await getLedgerSummary(0, 'today', dbName, now);
    expect(biz.totalIn).toBe(100000);
    expect(biz.totalOut).toBe(35000);
    expect(biz.allTimeBalance).toBe(65000);
    expect(biz.rows.length).toBe(2);
    // Newest row first, showing final running balance
    expect(biz.rows[0].runningBalance).toBe(65000);
    expect(biz.rows[1].runningBalance).toBe(100000);

    const personal = await getLedgerSummary(1, 'today', dbName, now);
    expect(personal.allTimeBalance).toBe(-90000);
    expect(personal.rows.length).toBe(1);
  });

  it('filters today vs week accurately', async () => {
    const dbName = 'slice2-filter-' + Math.random();
    const db = await getDb(dbName);
    const now = 1733664000; // fixed midday epoch
    const threeDaysAgo = now - 3 * 86400;

    await db.add('txs', { t: threeDaysAgo, k: 1, c: 11, a: 50000, b: 0 });
    await db.add('txs', { t: now - 60, k: 0, c: 2, a: 10000, b: 0 });
    db.close();

    const todayOnly = await getLedgerSummary(0, 'today', dbName, now);
    expect(todayOnly.rows.length).toBe(1);
    expect(todayOnly.allTimeBalance).toBe(40000);

    const weekView = await getLedgerSummary(0, 'week', dbName, now);
    expect(weekView.rows.length).toBe(2);
    expect(weekView.totalIn).toBe(50000);
    expect(weekView.totalOut).toBe(10000);
  });
});
