import { addMoney, subtractMoney } from '../../core/money/money';
import { getDb, type CompactTx } from '../../core/storage/db';

export type LedgerFilter = 'today' | 'week' | 'month';

export interface LedgerRow extends CompactTx {
  id: number;
  runningBalance: number;
}

export interface LedgerSummary {
  totalIn: number;
  totalOut: number;
  netBalance: number;
  allTimeBalance: number;
  cashBalance: number;
  mpesaBalance: number;
  rows: LedgerRow[];
}

const BUCKET_META_KEY = 'active_bucket';

export async function getActiveBucket(dbName?: string): Promise<0 | 1 | null> {
  const db = await getDb(dbName);
  try {
    const val = await db.get('meta', BUCKET_META_KEY);
    return val === 0 || val === 1 ? val : null;
  } finally {
    db.close();
  }
}

export async function setActiveBucket(bucket: 0 | 1, dbName?: string): Promise<void> {
  if (bucket !== 0 && bucket !== 1) throw new Error('ERR_BUCKET_INVALID');
  const db = await getDb(dbName);
  try {
    await db.put('meta', bucket, BUCKET_META_KEY);
  } finally {
    db.close();
  }
}

function getPeriodStartEpoch(filter: LedgerFilter, nowSec: number): number {
  const d = new Date(nowSec * 1000);
  if (filter === 'today') d.setHours(0, 0, 0, 0);
  else if (filter === 'week') { d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6); }
  else { d.setHours(0, 0, 0, 0); d.setDate(1); }
  return Math.floor(d.getTime() / 1000);
}

export async function getLedgerSummary(
  bucket: 0 | 1,
  filter: LedgerFilter,
  dbName?: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<LedgerSummary> {
  const db = await getDb(dbName);
  try {
    const all = await db.getAllFromIndex('txs', 'by-time');
    const bucketRows = all
      .filter((tx): tx is CompactTx & { id: number } =>
        tx.b === bucket && !tx.d && typeof tx.id === 'number'
      )
      .sort((a, b) => (a.t !== b.t ? a.t - b.t : a.id - b.id));

    let running = 0;
    let cashBalance = 0;
    let mpesaBalance = 0;
    const withBalance: LedgerRow[] = bucketRows.map((tx) => {
      running = tx.k === 1 ? addMoney(running, tx.a) : subtractMoney(running, tx.a);
      const method = tx.m ?? 0;
      if (method === 0) cashBalance = tx.k === 1 ? addMoney(cashBalance, tx.a) : subtractMoney(cashBalance, tx.a);
      if (method === 1) mpesaBalance = tx.k === 1 ? addMoney(mpesaBalance, tx.a) : subtractMoney(mpesaBalance, tx.a);
      return { ...tx, runningBalance: running };
    });

    const minEpoch = getPeriodStartEpoch(filter, nowSec);
    const periodRows = withBalance.filter((tx) => tx.t >= minEpoch);

    let totalIn = 0;
    let totalOut = 0;
    for (const row of periodRows) {
      if (row.k === 1) totalIn = addMoney(totalIn, row.a);
      else totalOut = addMoney(totalOut, row.a);
    }

    return {
      totalIn,
      totalOut,
      netBalance: subtractMoney(totalIn, totalOut),
      allTimeBalance: running,
      cashBalance,
      mpesaBalance,
      rows: periodRows.reverse(),
    };
  } finally {
    db.close();
  }
}
