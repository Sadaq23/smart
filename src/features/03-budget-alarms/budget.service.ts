import { addMoney, subtractMoney, toMinorUnits } from '../../core/money/money';
import { getDb } from '../../core/storage/db';
import { logEvent } from '../../core/logger/logger';

export type BudgetPeriod = 'daily' | 'weekly' | 'monthly';
export type AlertLevel = 'ok' | 'warn' | 'alarm';

export interface BudgetRule {
  limitMinor: number;
  period: BudgetPeriod;
}

export interface BudgetStatus {
  rule: BudgetRule;
  spentMinor: number;
  remainingMinor: number;
  overMinor: number;
  percent: number;
  level: AlertLevel;
}

function metaKey(bucket: 0 | 1): string {
  return `budget_${bucket}`;
}

function isValidRule(val: unknown): val is BudgetRule {
  if (typeof val !== 'object' || val === null) return false;
  const r = val as Record<string, unknown>;
  return (
    typeof r.limitMinor === 'number' &&
    Number.isSafeInteger(r.limitMinor) &&
    r.limitMinor > 0 &&
    (r.period === 'daily' || r.period === 'weekly' || r.period === 'monthly')
  );
}

function getPeriodStartEpoch(period: BudgetPeriod, nowSec: number): number {
  const d = new Date(nowSec * 1000);
  if (period === 'daily') {
    d.setHours(0, 0, 0, 0);
  } else if (period === 'weekly') {
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - 6);
  } else {
    d.setHours(0, 0, 0, 0);
    d.setDate(1);
  }
  return Math.floor(d.getTime() / 1000);
}

export async function getBudgetRule(
  bucket: 0 | 1,
  dbName?: string
): Promise<BudgetRule | null> {
  const db = await getDb(dbName);
  try {
    const val = await db.get('meta', metaKey(bucket));
    return isValidRule(val) ? val : null;
  } finally {
    db.close();
  }
}

export async function saveBudgetRule(
  bucket: 0 | 1,
  amountInput: string,
  period: BudgetPeriod,
  dbName?: string
): Promise<BudgetRule> {
  const limitMinor = toMinorUnits(amountInput);
  if (limitMinor <= 0) {
    throw new Error('ERR_BUDGET_POSITIVE_ONLY');
  }
  const rule: BudgetRule = { limitMinor, period };
  const db = await getDb(dbName);
  try {
    await db.put('meta', rule, metaKey(bucket));
    logEvent('INFO', 'SLICE3_BUDGET_SET', `b=${bucket},p=${period}`);
    return rule;
  } finally {
    db.close();
  }
}

export async function clearBudgetRule(bucket: 0 | 1, dbName?: string): Promise<void> {
  const db = await getDb(dbName);
  try {
    await db.delete('meta', metaKey(bucket));
    logEvent('INFO', 'SLICE3_BUDGET_CLEAR', `b=${bucket}`);
  } finally {
    db.close();
  }
}

export async function evaluateBudget(
  bucket: 0 | 1,
  dbName?: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<BudgetStatus | null> {
  const rule = await getBudgetRule(bucket, dbName);
  if (!rule) return null;

  const minEpoch = getPeriodStartEpoch(rule.period, nowSec);
  const db = await getDb(dbName);
  try {
    const rows = await db.getAllFromIndex('txs', 'by-time', IDBKeyRange.lowerBound(minEpoch));
    let spentMinor = 0;
    for (const tx of rows) {
      if (tx.b === bucket && tx.k === 0 && !tx.d) {
        spentMinor = addMoney(spentMinor, tx.a);
      }
    }

    const percent = Math.floor((spentMinor * 100) / rule.limitMinor);
    const diff = subtractMoney(rule.limitMinor, spentMinor);
    const remainingMinor = diff > 0 ? diff : 0;
    const overMinor = diff < 0 ? Math.abs(diff) : 0;

    let level: AlertLevel = 'ok';
    if (spentMinor >= rule.limitMinor) level = 'alarm';
    else if (percent >= 80) level = 'warn';

    return {
      rule,
      spentMinor,
      remainingMinor,
      overMinor,
      percent,
      level,
    };
  } finally {
    db.close();
  }
}
