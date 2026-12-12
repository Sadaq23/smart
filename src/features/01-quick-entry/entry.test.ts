import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import {
  getTodayEntryCount,
  getTrashEntries,
  restoreDeletedEntry,
  saveQuickEntry,
  softDeleteEntry,
} from './entry.service';

describe('v2 slice 1: quick entry (idempotency + cash/mpesa + 7-day trash)', () => {
  it('saves Cash and M-Pesa entries and blocks double-tap duplicates', async () => {
    const dbName = 'v2-entry-' + Math.random();
    const first = await saveQuickEntry(
      { kind: 1, bucket: 0, method: 1, amountInput: '1500', categoryId: 11, idempotencyKey: 'tap-1' },
      dbName
    );
    const dup = await saveQuickEntry(
      { kind: 1, bucket: 0, method: 1, amountInput: '1500', categoryId: 11, idempotencyKey: 'tap-1' },
      dbName
    );
    expect(dup.id).toBe(first.id);
    expect(first.m).toBe(1);
    expect(await getTodayEntryCount(0, dbName)).toBe(1);
  });

  it('soft-deletes to 7-day trash and restores cleanly', async () => {
    const dbName = 'v2-trash-' + Math.random();
    const saved = await saveQuickEntry(
      { kind: 0, bucket: 0, method: 0, amountInput: '250', categoryId: 2 },
      dbName
    );
    expect(await softDeleteEntry(saved.id, dbName)).toBe(true);
    expect(await getTodayEntryCount(0, dbName)).toBe(0);
    expect((await getTrashEntries(0, dbName)).length).toBe(1);

    expect(await restoreDeletedEntry(saved.id, dbName)).toBe(true);
    expect(await getTodayEntryCount(0, dbName)).toBe(1);
    expect((await getTrashEntries(0, dbName)).length).toBe(0);
  });
});
