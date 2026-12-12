import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getLedgerSummary } from '../02-ledger-view/ledger.service';
import {
  addCustomer,
  buildWhatsappReminderUrl,
  formatKenyaWaPhone,
  getDeniOverview,
  recordDeniEntry,
  undoDeniEntry,
} from './deni.service';

describe('v2 slice 2: deni credit book & whatsapp reminders', () => {
  it('formats Kenyan phone numbers and generates bilingual WhatsApp URLs', () => {
    expect(formatKenyaWaPhone('0712 345 678')).toBe('254712345678');
    expect(formatKenyaWaPhone('+254110123456')).toBe('254110123456');
    expect(formatKenyaWaPhone('123')).toBeNull();

    const url = buildWhatsappReminderUrl('Mama Njeri', '0722000111', 45000, 'sw');
    expect(url).toContain('https://wa.me/254722000111?text=');
    expect(decodeURIComponent(url ?? '')).toContain('KES 450');
  });

  it('tracks credit without faking cash, and atomically records Cash/M-Pesa on repayment', async () => {
    const dbName = 'v2-deni-' + Math.random();
    const cid = await addCustomer('John Kamau', '0722111222', 0, dbName);

    // Give KES 1,000 credit (no cash enters drawer yet)
    const credit = await recordDeniEntry(
      { customerId: cid, kind: 0, amountInput: '1000', dueDateStr: '2026-01-01' },
      dbName
    );
    expect((await getLedgerSummary(0, 'today', dbName)).allTimeBalance).toBe(0);

    const beforePay = await getDeniOverview(0, dbName, 1770000000);
    expect(beforePay.totalOwedMinor).toBe(100000);
    expect(beforePay.overdueCount).toBe(1);

    // Pay KES 600 via M-Pesa -> Deni drops to 400 AND M-Pesa balance gains 600
    const pay = await recordDeniEntry(
      { customerId: cid, kind: 1, amountInput: '600', method: 1 },
      dbName
    );
    const afterPay = await getDeniOverview(0, dbName, 1770000000);
    expect(afterPay.totalOwedMinor).toBe(40000);

    const ledger = await getLedgerSummary(0, 'today', dbName);
    expect(ledger.mpesaBalance).toBe(60000);

    // Undo repayment reverses both Deni and M-Pesa atomically
    await undoDeniEntry(pay.logId, pay.linkedTxId, dbName);
    expect((await getDeniOverview(0, dbName, 1770000000)).totalOwedMinor).toBe(100000);
    expect((await getLedgerSummary(0, 'today', dbName)).mpesaBalance).toBe(0);
    expect(credit.logId).toBeGreaterThan(0);
  });
});
