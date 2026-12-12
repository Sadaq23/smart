import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getLedgerSummary } from '../02-ledger-view/ledger.service';
import {
  confirmPendingMpesa,
  getPendingMpesaItems,
  ignorePendingMpesa,
  ingestMpesaItems,
} from './autoMpesa.service';

describe('v2 slice 4: auto-mpesa queue & smart category memory', () => {
  const sms1 =
    'KPL9988771 Confirmed. Ksh1,500.00 paid to KPLC PREPAID for account 123 on 12/12/26 at 1:00 PM. New M-PESA balance is Ksh5,000.00. Transaction cost, Ksh23.00.';
  const sms2 =
    'KPL9988772 Confirmed. Ksh800.00 paid to KPLC PREPAID for account 123 on 12/12/26 at 3:00 PM. New M-PESA balance is Ksh4,200.00. Transaction cost, Ksh0.00.';

  it('ingests unique M-Pesa items, remembers category choice, and saves to ledger', async () => {
    const dbName = 'v2-autompesa-' + Math.random();

    // Duplicate code in same batch must only add once
    const count = await ingestMpesaItems(
      [
        { code: 'KPL9988771', raw: sms1, t: 1765530000 },
        { code: 'KPL9988771', raw: sms1, t: 1765530000 },
      ],
      dbName
    );
    expect(count).toBe(1);

    const pending = await getPendingMpesaItems(0, dbName);
    expect(pending.length).toBe(1);

    // User chooses Personal (bucket 1) -> Airtime & Bills (25)
    await confirmPendingMpesa(
      pending[0],
      { bucket: 1, categoryId: 25, includeFee: true },
      dbName
    );

    const ledger = await getLedgerSummary(1, 'today', dbName, 1765530000);
    expect(ledger.mpesaBalance).toBe(-152300); // 1500 + 23 fee

    // Next KPLC receipt automatically remembers Personal + Category 25!
    await ingestMpesaItems([{ code: 'KPL9988772', raw: sms2, t: 1765537200 }], dbName);
    const nextPending = await getPendingMpesaItems(0, dbName);
    expect(nextPending[0].rememberedBucket).toBe(1);
    expect(nextPending[0].rememberedCategoryId).toBe(25);
  });

  it('ignores dismissed notifications cleanly', async () => {
    const dbName = 'v2-autompesa-ign-' + Math.random();
    await ingestMpesaItems([{ code: 'KPL9988771', raw: sms1, t: 1765530000 }], dbName);
    const pending = await getPendingMpesaItems(0, dbName);
    await ignorePendingMpesa(pending[0].id, dbName);
    expect((await getPendingMpesaItems(0, dbName)).length).toBe(0);
  });
});
