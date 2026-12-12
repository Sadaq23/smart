import { logEvent } from '../../core/logger/logger';
import { addMoney, formatMoney, subtractMoney, toMinorUnits } from '../../core/money/money';
import { getDb } from '../../core/storage/db';
import { getStockOverview } from '../08-lite-stock/stock.service';

export interface DailyCloseReport {
  dateKey: string;
  bucket: 0 | 1;
  todayCashIn: number;
  todayCashOut: number;
  todayCashNet: number;
  allTimeCashDrawer: number;
  todayMpesaIn: number;
  todayMpesaOut: number;
  todayMpesaNet: number;
  deniGivenToday: number;
  deniPaidToday: number;
  hasStock: boolean;
  todayTrueProfit: number;
  closedSnapshot?: { countedMinor: number; diffMinor: number; closedAt: number };
}

export interface CashReconcileResult {
  countedMinor: number;
  expectedMinor: number;
  diffMinor: number;
  absDiffMinor: number;
  status: 'match' | 'short' | 'over';
}

function localDateKey(nowSec: number): string {
  const d = new Date(nowSec * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function reconcileCash(expectedMinor: number, countedInput: string): CashReconcileResult {
  const countedMinor = toMinorUnits(countedInput);
  if (countedMinor < 0) throw new Error('ERR_CLOSE_NEGATIVE');

  const diffMinor = subtractMoney(countedMinor, expectedMinor);
  const absDiffMinor = Math.abs(diffMinor);
  const status: 'match' | 'short' | 'over' =
    diffMinor === 0 ? 'match' : diffMinor < 0 ? 'short' : 'over';

  return { countedMinor, expectedMinor, diffMinor, absDiffMinor, status };
}

export async function getDailyCloseReport(
  bucket: 0 | 1,
  dbName?: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<DailyCloseReport> {
  const startOfDay = new Date(nowSec * 1000);
  startOfDay.setHours(0, 0, 0, 0);
  const minEpoch = Math.floor(startOfDay.getTime() / 1000);
  const dateKey = localDateKey(nowSec);

  const db = await getDb(dbName);
  let todayCashIn = 0;
  let todayCashOut = 0;
  let allTimeCashDrawer = 0;
  let todayMpesaIn = 0;
  let todayMpesaOut = 0;
  let deniGivenToday = 0;
  let deniPaidToday = 0;
  let closedSnapshot: DailyCloseReport['closedSnapshot'];

  try {
    const txs = await db.getAllFromIndex('txs', 'by-time');
    for (const tx of txs) {
      if (tx.b !== bucket || tx.d) continue;
      const method = tx.m ?? 0;

      if (method === 0) {
        allTimeCashDrawer =
          tx.k === 1 ? addMoney(allTimeCashDrawer, tx.a) : subtractMoney(allTimeCashDrawer, tx.a);
      }
      if (tx.t < minEpoch) continue;

      if (method === 0) {
        if (tx.k === 1) todayCashIn = addMoney(todayCashIn, tx.a);
        else todayCashOut = addMoney(todayCashOut, tx.a);
      } else if (method === 1) {
        if (tx.k === 1) todayMpesaIn = addMoney(todayMpesaIn, tx.a);
        else todayMpesaOut = addMoney(todayMpesaOut, tx.a);
      }
    }

    if (bucket === 0) {
      const custIds = new Set(
        (await db.getAll('customers'))
          .filter((c) => c.b === 0 && typeof c.id === 'number')
          .map((c) => c.id as number)
      );
      const logs = await db.getAll('deni_logs');
      for (const l of logs) {
        if (!custIds.has(l.cid) || l.t < minEpoch) continue;
        if (l.k === 0) deniGivenToday = addMoney(deniGivenToday, l.a);
        else deniPaidToday = addMoney(deniPaidToday, l.a);
      }
    }

    const snap = await db.get('meta', `close_${bucket}_${dateKey}`);
    if (typeof snap === 'object' && snap !== null) {
      closedSnapshot = snap as DailyCloseReport['closedSnapshot'];
    }
  } finally {
    db.close();
  }

  let hasStock = false;
  let todayTrueProfit = subtractMoney(
    addMoney(todayCashIn, todayMpesaIn),
    addMoney(todayCashOut, todayMpesaOut)
  );
  if (bucket === 0) {
    const stock = await getStockOverview(dbName, nowSec);
    if (stock.items.length > 0) {
      hasStock = true;
      todayTrueProfit = stock.todayTrueProfitMinor;
    }
  }

  return {
    dateKey,
    bucket,
    todayCashIn,
    todayCashOut,
    todayCashNet: subtractMoney(todayCashIn, todayCashOut),
    allTimeCashDrawer,
    todayMpesaIn,
    todayMpesaOut,
    todayMpesaNet: subtractMoney(todayMpesaIn, todayMpesaOut),
    deniGivenToday,
    deniPaidToday,
    hasStock,
    todayTrueProfit,
    closedSnapshot,
  };
}

export async function saveDailyCloseSnapshot(
  bucket: 0 | 1,
  dateKey: string,
  result: CashReconcileResult,
  dbName?: string
): Promise<void> {
  const db = await getDb(dbName);
  try {
    await db.put(
      'meta',
      {
        countedMinor: result.countedMinor,
        diffMinor: result.diffMinor,
        closedAt: Math.floor(Date.now() / 1000),
      },
      `close_${bucket}_${dateKey}`
    );
    logEvent('INFO', 'SLICE10_DAY_CLOSED', `b=${bucket},s=${result.status}`);
  } finally {
    db.close();
  }
}

export function formatCloseReportText(r: DailyCloseReport): string {
  const title = r.bucket === 0 ? 'SHOP DAILY CLOSE' : 'HOME DAILY SUMMARY';
  const lines = [
    `SMART LEDGER — ${title} (${r.dateKey})`,
    `Cash In: ${formatMoney(r.todayCashIn, 'KES')} | Cash Out: ${formatMoney(r.todayCashOut, 'KES')}`,
    `Expected Cash Drawer: ${formatMoney(r.allTimeCashDrawer, 'KES')}`,
    `M-Pesa In: ${formatMoney(r.todayMpesaIn, 'KES')} | M-Pesa Out: ${formatMoney(r.todayMpesaOut, 'KES')}`,
  ];
  if (r.bucket === 0) {
    lines.push(`Deni Given Today: ${formatMoney(r.deniGivenToday, 'KES')}`);
    lines.push(`${r.hasStock ? 'True Profit Today' : 'Net Today'}: ${formatMoney(r.todayTrueProfit, 'KES')}`);
  }
  if (r.closedSnapshot) {
    lines.push(`Physical Cash Counted: ${formatMoney(r.closedSnapshot.countedMinor, 'KES')}`);
  }
  return lines.join('\n');
}
