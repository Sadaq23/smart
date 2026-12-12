import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { saveQuickEntry } from '../01-quick-entry/entry.service';
import { addCustomer, recordDeniEntry } from '../07-deni-book/deni.service';
import {
  formatCloseReportText,
  getDailyCloseReport,
  reconcileCash,
  saveDailyCloseSnapshot,
} from './closeDay.service';

describe('v2 slice 5: daily close & cash drawer reconciliation', () => {
  it('reconciles exact, short, and over cash counts cleanly', () => {
    expect(reconcileCash(150000, '1500').status).toBe('match');

    const shortRes = reconcileCash(150000, '1350');
    expect(shortRes.status).toBe('short');
    expect(shortRes.absDiffMinor).toBe(15000);

    const overRes = reconcileCash(150000, '1600');
    expect(overRes.status).toBe('over');
    expect(overRes.absDiffMinor).toBe(10000);
  });

  it('aggregates Cash, M-Pesa, Deni, and saves close snapshot', async () => {
    const dbName = 'v2-close-' + Math.random();

    await saveQuickEntry({ kind: 1, bucket: 0, method: 0, amountInput: '2000', categoryId: 11 }, dbName);
    await saveQuickEntry({ kind: 0, bucket: 0, method: 0, amountInput: '300', categoryId: 2 }, dbName);
    await saveQuickEntry({ kind: 1, bucket: 0, method: 1, amountInput: '1500', categoryId: 11 }, dbName);

    const cid = await addCustomer('Ali', '0722111333', 0, dbName);
    await recordDeniEntry({ customerId: cid, kind: 0, amountInput: '400' }, dbName);

    let report = await getDailyCloseReport(0, dbName);
    expect(report.todayCashIn).toBe(200000);
    expect(report.todayCashOut).toBe(30000);
    expect(report.allTimeCashDrawer).toBe(170000);
    expect(report.todayMpesaIn).toBe(150000);
    expect(report.deniGivenToday).toBe(40000);

    const rec = reconcileCash(report.allTimeCashDrawer, '1700');
    await saveDailyCloseSnapshot(0, report.dateKey, rec, dbName);

    report = await getDailyCloseReport(0, dbName);
    expect(report.closedSnapshot?.countedMinor).toBe(170000);
    expect(formatCloseReportText(report)).toContain('Expected Cash Drawer: KES 1,700');
  });
});
