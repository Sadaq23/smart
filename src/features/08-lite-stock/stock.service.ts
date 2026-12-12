import { eventBus } from '../../core/events/eventBus';
import { logEvent } from '../../core/logger/logger';
import { addMoney, subtractMoney, toMinorUnits } from '../../core/money/money';
import { getDb, sanitizeTx } from '../../core/storage/db';

export interface StockItem {
  id: number;
  name: string;
  buy: number;
  sell: number;
  qty: number;
  minQty: number;
}

export interface StockOverview {
  items: StockItem[];
  lowStockCount: number;
  inventoryValueMinor: number;
  todaySalesMinor: number;
  todayCogsMinor: number;
  todayOpExMinor: number;
  todayTrueProfitMinor: number;
}

export async function addStockItem(
  input: { name: string; buyInput: string; sellInput: string; qty: number; minQty?: number },
  dbName?: string
): Promise<number> {
  const name = input.name.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 50);
  if (!name) throw new Error('ERR_STOCK_NAME');

  const buy = toMinorUnits(input.buyInput || '0');
  const sell = toMinorUnits(input.sellInput);
  if (buy < 0 || sell <= 0) throw new Error('ERR_STOCK_PRICE');
  if (!Number.isSafeInteger(input.qty) || input.qty < 0) throw new Error('ERR_STOCK_QTY');

  const minQty = input.minQty ?? 3;
  if (!Number.isSafeInteger(minQty) || minQty < 0) throw new Error('ERR_STOCK_QTY');

  const db = await getDb(dbName);
  try {
    const id = await db.add('items', { name, buy, sell, qty: input.qty, minQty });
    logEvent('INFO', 'STOCK_ITEM_ADD', `id=${id}`);
    return id;
  } finally {
    db.close();
  }
}

export async function sellStockItem(
  input: { itemId: number; qtySold: number; method?: 0 | 1; idempotencyKey?: string },
  dbName?: string
): Promise<{ txId: number; itemId: number; deducted: number; revenueMinor: number; profitMinor: number }> {
  if (!Number.isSafeInteger(input.qtySold) || input.qtySold <= 0) {
    throw new Error('ERR_STOCK_QTY');
  }
  const method = input.method ?? 0;
  const now = Math.floor(Date.now() / 1000);

  const db = await getDb(dbName);
  try {
    const tx = db.transaction(['items', 'txs'], 'readwrite');
    if (input.idempotencyKey) {
      const allTxs = await tx.objectStore('txs').getAll();
      const dup = allTxs.find((x) => !x.d && x.kId === input.idempotencyKey);
      if (dup && typeof dup.id === 'number') {
        const rev = dup.a;
        const cst = dup.cost ?? 0;
        return { txId: dup.id, itemId: input.itemId, deducted: 0, revenueMinor: rev, profitMinor: rev - cst };
      }
    }

    const item = await tx.objectStore('items').get(input.itemId);
    if (!item) throw new Error('ERR_STOCK_NOT_FOUND');

    const prevQty = item.qty;
    item.qty = Math.max(0, item.qty - input.qtySold);
    const deducted = prevQty - item.qty;
    await tx.objectStore('items').put(item);

    const revenueMinor = item.sell * input.qtySold;
    const costMinor = item.buy * input.qtySold;
    const row = sanitizeTx({
      t: now,
      k: 1,
      c: 11,
      a: revenueMinor,
      cost: costMinor,
      b: 0,
      m: method,
      n: `${input.qtySold}x ${item.name}`.slice(0, 120),
      kId: input.idempotencyKey,
    });
    const txId = await tx.objectStore('txs').add(row);
    await tx.done;

    logEvent('INFO', 'STOCK_SOLD', `id=${input.itemId},q=${input.qtySold}`);
    eventBus.emit('tx:added', { kind: 1, bucket: 0 });
    return {
      txId,
      itemId: input.itemId,
      deducted,
      revenueMinor,
      profitMinor: subtractMoney(revenueMinor, costMinor),
    };
  } finally {
    db.close();
  }
}

export async function undoStockSale(
  txId: number,
  itemId: number,
  deductedQty: number,
  dbName?: string
): Promise<void> {
  const db = await getDb(dbName);
  try {
    const tx = db.transaction(['items', 'txs'], 'readwrite');
    const item = await tx.objectStore('items').get(itemId);
    if (item && deductedQty > 0) {
      item.qty += deductedQty;
      await tx.objectStore('items').put(item);
    }
    const existingTx = await tx.objectStore('txs').get(txId);
    if (existingTx && !existingTx.d) {
      existingTx.d = Math.floor(Date.now() / 1000);
      await tx.objectStore('txs').put(existingTx);
    }
    await tx.done;
    logEvent('INFO', 'STOCK_SALE_UNDO', `tx=${txId}`);
  } finally {
    db.close();
  }
}

export async function restockItem(
  input: { itemId: number; addQty: number; recordExpense: boolean; method?: 0 | 1 },
  dbName?: string
): Promise<void> {
  if (!Number.isSafeInteger(input.addQty) || input.addQty <= 0) {
    throw new Error('ERR_STOCK_QTY');
  }
  const method = input.method ?? 0;
  const now = Math.floor(Date.now() / 1000);

  const db = await getDb(dbName);
  try {
    const tx = db.transaction(['items', 'txs'], 'readwrite');
    const item = await tx.objectStore('items').get(input.itemId);
    if (!item) throw new Error('ERR_STOCK_NOT_FOUND');

    item.qty += input.addQty;
    await tx.objectStore('items').put(item);

    const spendMinor = item.buy * input.addQty;
    if (input.recordExpense && spendMinor > 0) {
      const row = sanitizeTx({
        t: now,
        k: 0,
        c: 1, // Stock / Goods (inventory asset, excluded from daily operating loss)
        a: spendMinor,
        b: 0,
        m: method,
        n: `Restock: ${input.addQty}x ${item.name}`.slice(0, 120),
      });
      await tx.objectStore('txs').add(row);
    }
    await tx.done;
    logEvent('INFO', 'STOCK_RESTOCK', `id=${input.itemId},q=${input.addQty}`);
    if (input.recordExpense && spendMinor > 0) {
      eventBus.emit('tx:added', { kind: 0, bucket: 0 });
    }
  } finally {
    db.close();
  }
}

export async function getStockOverview(
  dbName?: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<StockOverview> {
  const startOfDay = new Date(nowSec * 1000);
  startOfDay.setHours(0, 0, 0, 0);
  const minEpoch = Math.floor(startOfDay.getTime() / 1000);

  const db = await getDb(dbName);
  try {
    const items = (await db.getAll('items'))
      .filter((i): i is StockItem => typeof i.id === 'number')
      .sort((a, b) => {
        const aLow = a.qty <= a.minQty ? 0 : 1;
        const bLow = b.qty <= b.minQty ? 0 : 1;
        return aLow !== bLow ? aLow - bLow : a.name.localeCompare(b.name);
      });

    let inventoryValueMinor = 0;
    let lowStockCount = 0;
    for (const item of items) {
      inventoryValueMinor = addMoney(inventoryValueMinor, item.buy * item.qty);
      if (item.qty <= item.minQty) lowStockCount += 1;
    }

    const todayTxs = await db.getAllFromIndex('txs', 'by-time', IDBKeyRange.lowerBound(minEpoch));
    let todaySalesMinor = 0;
    let todayCogsMinor = 0;
    let todayOpExMinor = 0;

    for (const row of todayTxs) {
      if (row.b !== 0 || row.d) continue;
      if (row.k === 1) {
        todaySalesMinor = addMoney(todaySalesMinor, row.a);
        todayCogsMinor = addMoney(todayCogsMinor, row.cost ?? 0);
      } else if (row.c !== 1) {
        // Operating expense (excludes c=1 Stock/Goods restock)
        todayOpExMinor = addMoney(todayOpExMinor, row.a);
      }
    }

    const todayTrueProfitMinor = subtractMoney(
      todaySalesMinor,
      addMoney(todayCogsMinor, todayOpExMinor)
    );

    return {
      items,
      lowStockCount,
      inventoryValueMinor,
      todaySalesMinor,
      todayCogsMinor,
      todayOpExMinor,
      todayTrueProfitMinor,
    };
  } finally {
    db.close();
  }
}
