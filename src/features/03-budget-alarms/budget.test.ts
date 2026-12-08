import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getDb } from '../../core/storage/db';
import {
  clearBudgetRule,
  evaluateBudget,
  getBudgetRule,
  saveBudgetRule,
} from './budget.service';

describe('slice 3: budget limits & alarm evaluator', () => {
  it('saves, isolates Business vs Personal, and clears budget rules', async () => {
    const dbName = 'slice3-rule-' + Math.random();
    await saveBudgetRule(0, '5,000', 'weekly', dbName);
    await saveBudgetRule(1, '1,000', 'daily', dbName);

    expect((await getBudgetRule(0, dbName))?.limitMinor).toBe(500000);
    expect((await getBudgetRule(1, dbName))?.period).toBe('daily');

    await clearBudgetRule(0, dbName);
    expect(await getBudgetRule(0, dbName)).toBeNull();
    expect(await getBudgetRule(1, dbName)).not.toBeNull();
  });

  it('triggers ok (<80%), warn (80-99%), and alarm (>=100%) on Money Out only', async () => {
    const dbName = 'slice3-eval-' + Math.random();
    const now = 1733664000;
    await saveBudgetRule(0, '1000', 'daily', dbName);

    const db = await getDb(dbName);
    // Money In must NOT count as spending
    await db.add('txs', { t: now - 300, k: 1, c: 11, a: 500000, b: 0 });
    // Personal spending must NOT affect Business budget
    await db.add('txs', { t: now - 250, k: 0, c: 21, a: 500000, b: 1 });
    // Spend 500 of 1000 (50% => ok)
    await db.add('txs', { t: now - 200, k: 0, c: 1, a: 50000, b: 0 });
    db.close();

    const s1 = await evaluateBudget(0, dbName, now);
    expect(s1?.level).toBe('ok');
    expect(s1?.percent).toBe(50);

    // Spend another 350 => 850 of 1000 (85% => warn)
    const db2 = await getDb(dbName);
    await db2.add('txs', { t: now - 100, k: 0, c: 2, a: 35000, b: 0 });
    db2.close();

    const s2 = await evaluateBudget(0, dbName, now);
    expect(s2?.level).toBe('warn');
    expect(s2?.remainingMinor).toBe(15000);

    // Spend another 300 => 1150 of 1000 (115% => alarm, 150 over)
    const db3 = await getDb(dbName);
    await db3.add('txs', { t: now - 10, k: 0, c: 2, a: 30000, b: 0 });
    db3.close();

    const s3 = await evaluateBudget(0, dbName, now);
    expect(s3?.level).toBe('alarm');
    expect(s3?.overMinor).toBe(15000);
  });

  it('rejects zero or negative budget limits', async () => {
    const dbName = 'slice3-bad-' + Math.random();
    await expect(saveBudgetRule(0, '0', 'daily', dbName)).rejects.toThrow(
      'ERR_BUDGET_POSITIVE_ONLY'
    );
  });
});
