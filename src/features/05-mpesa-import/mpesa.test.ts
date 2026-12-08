import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { parseMpesaSms } from './mpesaParser';
import { saveParsedMpesa } from './mpesa.service';

describe('slice 5: Kenyan M-Pesa SMS parser & importer', () => {
  it('parses sent money with fee accurately', () => {
    const sms =
      'ABCDE12345 Confirmed. Ksh1,500.00 sent to JOHN DOE 0722000000 on 8/12/26 at 3:41 PM. New M-PESA balance is Ksh1,205.10. Transaction cost, Ksh23.00.';
    const res = parseMpesaSms(sms, 0);

    expect(res.code).toBe('ABCDE12345');
    expect(res.kind).toBe(0);
    expect(res.amountMinor).toBe(150000);
    expect(res.feeMinor).toBe(2300);
    expect(res.party).toContain('JOHN DOE');
  });

  it('parses Paybill / Till payments and guesses category', () => {
    const kplc =
      'SKC1AB2CD3 Confirmed. Ksh1,250.00 paid to KPLC PREPAID for account 142233 on 8/12/26 at 2:15 PM. New M-PESA balance is Ksh3,450.00. Transaction cost, Ksh0.00.';
    const res = parseMpesaSms(kplc, 0);

    expect(res.kind).toBe(0);
    expect(res.party).toBe('KPLC PREPAID');
    expect(res.suggestedCategoryId).toBe(3); // Rent & Bills
  });

  it('parses received money, agent withdrawal, and airtime', () => {
    const rx =
      'TIQ4H2KL7S Confirmed. You have received Ksh4,500.00 from MARY WANJIKU 0711000000 on 8/12/26 at 10:00 AM. New M-PESA balance is Ksh5,000.00.';
    expect(parseMpesaSms(rx, 0).kind).toBe(1);
    expect(parseMpesaSms(rx, 0).suggestedCategoryId).toBe(11);

    const wd =
      'UAB123XYZ9 Confirmed.on 8/12/26 at 1:00 PM Withdraw Ksh1,000.00 from 123456 - MAMA SHOP New M-PESA balance is Ksh500.00. Transaction cost, Ksh29.00.';
    expect(parseMpesaSms(wd, 1).amountMinor).toBe(100000);
    expect(parseMpesaSms(wd, 1).feeMinor).toBe(2900);

    const air =
      'UCD456MNO1 Confirmed. You bought Ksh50.00 of airtime on 8/12/26 at 9:00 AM. New M-PESA balance is Ksh450.00.';
    expect(parseMpesaSms(air, 1).suggestedCategoryId).toBe(25);
  });

  it('blocks duplicate M-Pesa receipt codes and saves fee total cleanly', async () => {
    const dbName = 'slice5-dup-' + Math.random();
    const sms =
      'ZZZ999AAA1 Confirmed. Ksh500.00 sent to SUPPLIER ONE on 8/12/26 at 4:00 PM. New M-PESA balance is Ksh100.00. Transaction cost, Ksh13.00.';
    const parsed = parseMpesaSms(sms, 0);

    const saved = await saveParsedMpesa(
      parsed,
      { bucket: 0, categoryId: parsed.suggestedCategoryId, includeFee: true },
      dbName
    );
    expect(saved.a).toBe(51300); // 500 + 13 fee

    await expect(
      saveParsedMpesa(
        parsed,
        { bucket: 0, categoryId: parsed.suggestedCategoryId, includeFee: true },
        dbName
      )
    ).rejects.toThrow('ERR_MPESA_DUPLICATE');
  });

  it('rejects non-M-Pesa text safely', () => {
    expect(() => parseMpesaSms('Hello call me later', 0)).toThrow(
      'ERR_MPESA_UNRECOGNIZED'
    );
  });
});
