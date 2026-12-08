import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { saveQuickEntry, undoQuickEntry, getTodayEntryCount } from './entry.service';

describe('slice 1: quick entry (business & personal)', () => {
  it('saves Business and Personal entries separately', async () => {
    const dbName = 'slice1-test-' + Math.random();

    const sale = await saveQuickEntry(
      { kind: 1, bucket: 0, amountInput: '1,500.50', categoryId: 11, note: 'sales' },
      dbName
    );
    expect(sale.a).toBe(150050);
    expect(sale.b).toBe(0);

    const food = await saveQuickEntry(
      { kind: 0, bucket: 1, amountInput: '400', categoryId: 21, note: 'groceries' },
      dbName
    );
    expect(food.b).toBe(1);

    expect(await getTodayEntryCount(0, dbName)).toBe(1);
    expect(await getTodayEntryCount(1, dbName)).toBe(1);
  });

  it('supports instant undo', async () => {
    const dbName = 'slice1-undo-' + Math.random();
    const saved = await saveQuickEntry(
      { kind: 0, bucket: 0, amountInput: '250', categoryId: 2 },
      dbName
    );

    expect(await undoQuickEntry(saved.id, dbName)).toBe(true);
    expect(await getTodayEntryCount(0, dbName)).toBe(0);
    expect(await undoQuickEntry(saved.id, dbName)).toBe(false);
  });

  it('rejects Personal entries using Business categories and invalid amounts', async () => {
    const dbName = 'slice1-invalid-' + Math.random();

    await expect(
      saveQuickEntry({ kind: 1, bucket: 1, amountInput: '100', categoryId: 11 }, dbName)
    ).rejects.toThrow('ERR_ENTRY_CATEGORY');

    await expect(
      saveQuickEntry({ kind: 0, bucket: 0, amountInput: '0', categoryId: 1 }, dbName)
    ).rejects.toThrow('ERR_ENTRY_POSITIVE_ONLY');
  });
});
