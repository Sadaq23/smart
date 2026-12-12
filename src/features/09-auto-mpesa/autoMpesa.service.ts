import { logEvent } from '../../core/logger/logger';
import { getDb } from '../../core/storage/db';
import type { NativeMpesaItem } from '../../core/platform/mpesaPort';
import { isValidCategory } from '../01-quick-entry/categories';
import { isDuplicateMpesaCode, saveParsedMpesa } from '../05-mpesa-import/mpesa.service';
import { parseMpesaSms, type ParsedMpesa } from '../05-mpesa-import/mpesaParser';

export interface PendingMpesaItem {
  id: number;
  code: string;
  raw: string;
  t: number;
  parsed: ParsedMpesa;
  rememberedBucket?: 0 | 1;
  rememberedCategoryId?: number;
}

type CatMemory = Record<string, { b: 0 | 1; c: number }>;
const MEMORY_META_KEY = 'mpesa_cat_memory';

function partyKey(party: string): string {
  return party.toUpperCase().replace(/\d+/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

async function getCategoryMemory(dbName?: string): Promise<CatMemory> {
  const db = await getDb(dbName);
  try {
    const val = await db.get('meta', MEMORY_META_KEY);
    return typeof val === 'object' && val !== null ? (val as CatMemory) : {};
  } finally {
    db.close();
  }
}

async function saveCategoryMemory(
  party: string,
  bucket: 0 | 1,
  categoryId: number,
  dbName?: string
): Promise<void> {
  const key = partyKey(party);
  if (!key) return;
  const db = await getDb(dbName);
  try {
    const current = ((await db.get('meta', MEMORY_META_KEY)) as CatMemory | undefined) ?? {};
    current[key] = { b: bucket, c: categoryId };
    await db.put('meta', current, MEMORY_META_KEY);
  } finally {
    db.close();
  }
}

export async function ingestMpesaItems(
  items: NativeMpesaItem[],
  dbName?: string
): Promise<number> {
  if (items.length === 0) return 0;
  let added = 0;

  for (const item of items) {
    try {
      parseMpesaSms(item.raw, 0);
    } catch {
      continue;
    }
    if (await isDuplicateMpesaCode(item.code, dbName)) continue;

    const db = await getDb(dbName);
    try {
      const existing = await db.getAll('mpesa_queue');
      if (existing.some((q) => q.code === item.code)) continue;
      await db.add('mpesa_queue', {
        code: item.code,
        raw: item.raw.slice(0, 2000),
        t: item.t || Math.floor(Date.now() / 1000),
        status: 0,
      });
      added += 1;
    } finally {
      db.close();
    }
  }

  if (added > 0) logEvent('INFO', 'AUTO_MPESA_INGEST', `added=${added}`);
  return added;
}

export async function getPendingMpesaItems(
  activeBucket: 0 | 1,
  dbName?: string
): Promise<PendingMpesaItem[]> {
  const memory = await getCategoryMemory(dbName);
  const db = await getDb(dbName);
  try {
    const all = await db.getAll('mpesa_queue');
    const pending: PendingMpesaItem[] = [];

    for (const row of all) {
      if (row.status !== 0 || typeof row.id !== 'number') continue;
      try {
        const mem = memory[partyKey(parseMpesaSms(row.raw, activeBucket).party)];
        const targetBucket = mem?.b ?? activeBucket;
        const parsed = parseMpesaSms(row.raw, targetBucket);
        const validMemCat =
          mem && isValidCategory(mem.c, parsed.kind, targetBucket) ? mem.c : undefined;

        pending.push({
          id: row.id,
          code: row.code,
          raw: row.raw,
          t: row.t,
          parsed,
          rememberedBucket: mem?.b,
          rememberedCategoryId: validMemCat,
        });
      } catch {
        // Ignore unparseable legacy rows
      }
    }
    return pending.sort((a, b) => b.t - a.t);
  } finally {
    db.close();
  }
}

export async function confirmPendingMpesa(
  item: PendingMpesaItem,
  options: { bucket: 0 | 1; categoryId: number; includeFee: boolean },
  dbName?: string
): Promise<0 | 1> {
  await saveParsedMpesa(item.parsed, options, dbName);
  await saveCategoryMemory(item.parsed.party, options.bucket, options.categoryId, dbName);

  const db = await getDb(dbName);
  try {
    const row = await db.get('mpesa_queue', item.id);
    if (row) {
      row.status = 1;
      await db.put('mpesa_queue', row);
    }
  } finally {
    db.close();
  }
  return item.parsed.kind;
}

export async function ignorePendingMpesa(id: number, dbName?: string): Promise<void> {
  const db = await getDb(dbName);
  try {
    const row = await db.get('mpesa_queue', id);
    if (row) {
      row.status = 2;
      await db.put('mpesa_queue', row);
    }
    logEvent('INFO', 'AUTO_MPESA_IGNORE', `id=${id}`);
  } finally {
    db.close();
  }
}
