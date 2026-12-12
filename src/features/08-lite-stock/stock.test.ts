import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { saveQuickEntry } from '../01-quick-entry/entry.service';
import {
  addStockItem,
  getStockOverview,
  restockItem,
  sellStockItem,
  undoStockSale,
} from './stock.service';

describe('v2 slice 3: lite shop stock & true daily profit', () => {
  it('computes true profit accurately excluding inventory restock spend', async () => {
    const dbName = 'v2-stock-' + Math.random();
    const sugarId = await addStockItem(
      { name: '2kg Sugar', buyInput: '280', sellInput: '320', qty: 10, minQty: 3 },
      dbName
    );

    // Restock 5 more bags (KES 1,400 spent on inventory asset — not an operating loss)
    await restockItem({ itemId: sugarId, addQty: 5, recordExpense: true, method: 1 }, dbName);

    // Sell 3 bags via Cash -> revenue 960, COGS 840, gross profit 120
    const sale = await sellStockItem(
      { itemId: sugarId, qtySold: 3, method: 0, idempotencyKey: 'sell-1' },
      dbName
    );
    expect(sale.revenueMinor).toBe(96000);
    expect(sale.profitMinor).toBe(12000);

    // Operating expense: Transport KES 50 -> True Profit = 120 - 50 = KES 70
    await saveQuickEntry(
      { kind: 0, bucket: 0, method: 0, amountInput: '50', categoryId: 2 },
      dbName
    );

    const ov = await getStockOverview(dbName);
    expect(ov.items[0].qty).toBe(12); // 10 + 5 - 3
    expect(ov.todaySalesMinor).toBe(96000);
    expect(ov.todayCogsMinor).toBe(84000);
    expect(ov.todayOpExMinor).toBe(5000);
    expect(ov.todayTrueProfitMinor).toBe(7000); // KES 70
  });

  it('undoes a sale atomically and detects low stock', async () => {
    const dbName = 'v2-stock-undo-' + Math.random();
    const breadId = await addStockItem(
      { name: 'Bread', buyInput: '55', sellInput: '65', qty: 4, minQty: 2 },
      dbName
    );

    const sale = await sellStockItem({ itemId: breadId, qtySold: 3, method: 0 }, dbName);
    let ov = await getStockOverview(dbName);
    expect(ov.items[0].qty).toBe(1);
    expect(ov.lowStockCount).toBe(1);

    await undoStockSale(sale.txId, sale.itemId, sale.deducted, dbName);
    ov = await getStockOverview(dbName);
    expect(ov.items[0].qty).toBe(4);
    expect(ov.todaySalesMinor).toBe(0);
  });
});
