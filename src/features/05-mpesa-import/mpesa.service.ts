import { logEvent } from '../../core/logger/logger';
import { addMoney, fromMinorUnits } from '../../core/money/money';
import { getDb } from '../../core/storage/db';
import { saveQuickEntry, type SavedEntry } from '../01-quick-entry/entry.service';
import type { ParsedMpesa } from './mpesaParser';

export async function isDuplicateMpesaCode(code: string, dbName?: string): Promise<boolean> {
  if (!code || code === 'MPESA') return false;
  const tag = `[${code}]`;
  const db = await getDb(dbName);
  try {
    const all = await db.getAll('txs');
    return all.some((tx) => !tx.d && (tx.n?.startsWith(tag) ?? false));
  } finally {
    db.close();
  }
}

export async function saveParsedMpesa(
  parsed: ParsedMpesa,
  options: { bucket: 0 | 1; categoryId: number; includeFee: boolean },
  dbName?: string
): Promise<SavedEntry> {
  if (await isDuplicateMpesaCode(parsed.code, dbName)) {
    throw new Error('ERR_MPESA_DUPLICATE');
  }

  const totalMinor =
    options.includeFee && parsed.kind === 0
      ? addMoney(parsed.amountMinor, parsed.feeMinor)
      : parsed.amountMinor;

  const feeTag = options.includeFee && parsed.kind === 0 && parsed.feeMinor > 0 ? ' +fee' : '';
  const note = `[${parsed.code}] ${parsed.party}${feeTag}`.slice(0, 120);

  const saved = await saveQuickEntry(
    {
      kind: parsed.kind,
      bucket: options.bucket,
      method: 1,
      amountInput: String(fromMinorUnits(totalMinor)),
      categoryId: options.categoryId,
      note,
      idempotencyKey: parsed.code !== 'MPESA' ? `mpesa_${parsed.code}` : undefined,
    },
    dbName
  );
  logEvent('INFO', 'SLICE5_MPESA_SAVED', `k=${parsed.kind},c=${options.categoryId}`);
  return saved;
}
