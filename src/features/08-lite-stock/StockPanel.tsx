import { useEffect, useState, type FormEvent } from 'react';
import { formatMoney } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import {
  addStockItem,
  getStockOverview,
  restockItem,
  sellStockItem,
  undoStockSale,
  type StockItem,
  type StockOverview,
} from './stock.service';

interface StockPanelProps {
  refreshTick: number;
  onDataChanged: () => void;
}

export function StockPanel({ refreshTick, onDataChanged }: StockPanelProps) {
  const [ov, setOv] = useState<StockOverview>({
    items: [], lowStockCount: 0, inventoryValueMinor: 0,
    todaySalesMinor: 0, todayCogsMinor: 0, todayOpExMinor: 0, todayTrueProfitMinor: 0,
  });
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [buyInput, setBuyInput] = useState('');
  const [sellInput, setSellInput] = useState('');
  const [qtyInput, setQtyInput] = useState('10');
  const [minInput, setMinInput] = useState('3');
  const [activeItem, setActiveItem] = useState<StockItem | null>(null);
  const [actionMode, setActionMode] = useState<'sell' | 'restock' | null>(null);
  const [qtyAction, setQtyAction] = useState('1');
  const [method, setMethod] = useState<0 | 1>(0);
  const [recordExpense, setRecordExpense] = useState(true);
  const [errMsg, setErrMsg] = useState('');
  const [lastSale, setLastSale] = useState<{ txId: number; itemId: number; deducted: number; label: string } | null>(null);

  useEffect(() => {
    getStockOverview().then(setOv).catch(() => {});
  }, [refreshTick]);

  async function handleAddItem(e: FormEvent) {
    e.preventDefault();
    setErrMsg('');
    try {
      await addStockItem({
        name,
        buyInput,
        sellInput,
        qty: parseInt(qtyInput || '0', 10),
        minQty: parseInt(minInput || '3', 10),
      });
      setName(''); setBuyInput(''); setSellInput(''); setQtyInput('10');
      setAdding(false);
      onDataChanged();
    } catch {
      setErrMsg('Enter item name, valid prices, and starting quantity.');
    }
  }

  async function handleItemAction(e: FormEvent) {
    e.preventDefault();
    if (!activeItem || !actionMode) return;
    setErrMsg('');
    const q = parseInt(qtyAction || '0', 10);
    try {
      if (actionMode === 'sell') {
        const res = await sellStockItem({
          itemId: activeItem.id,
          qtySold: q,
          method,
          idempotencyKey: `sell_${activeItem.id}_${Date.now()}`,
        });
        setLastSale({
          txId: res.txId,
          itemId: res.itemId,
          deducted: res.deducted,
          label: `${q}x ${activeItem.name} (${formatMoney(res.revenueMinor, 'KES')})`,
        });
      } else {
        await restockItem({ itemId: activeItem.id, addQty: q, recordExpense, method });
      }
      setActiveItem(null);
      setActionMode(null);
      onDataChanged();
    } catch {
      setErrMsg('Please enter a quantity of 1 or more.');
    }
  }

  async function handleUndoSale() {
    if (!lastSale) return;
    await undoStockSale(lastSale.txId, lastSale.itemId, lastSale.deducted);
    setLastSale(null);
    onDataChanged();
  }

  return (
    <section className="card" aria-label="Shop Stock">
      <div className="summary-grid">
        <div className="summary-box">
          <span className="summary-label">Stock Value</span>
          <span className="summary-val">{formatMoney(ov.inventoryValueMinor, 'KES')}</span>
        </div>
        <div className="summary-box">
          <span className="summary-label">Low Stock Items</span>
          <span className={`summary-val ${ov.lowStockCount > 0 ? 'text-out' : 'text-in'}`}>
            {ov.lowStockCount}
          </span>
        </div>
      </div>

      {lastSale && (
        <div className="undo-box" role="status">
          <p className="undo-text">Sold: {lastSale.label}</p>
          <BigButton variant="neutral" onClick={handleUndoSale}>Undo Sale</BigButton>
        </div>
      )}

      {activeItem && actionMode ? (
        <form onSubmit={handleItemAction} className="entry-form">
          <h2 className="section-title">
            {actionMode === 'sell' ? `Sell: ${activeItem.name}` : `Restock: ${activeItem.name}`}
          </h2>
          <div className="two-col-grid">
            <button type="button" className={`filter-btn ${method === 0 ? 'filter-btn-active' : ''}`} onClick={() => setMethod(0)}>Cash</button>
            <button type="button" className={`filter-btn ${method === 1 ? 'filter-btn-active' : ''}`} onClick={() => setMethod(1)}>M-Pesa</button>
          </div>
          <label className="field-label" htmlFor="stock-qty-act">Quantity</label>
          <input id="stock-qty-act" className="big-input" type="number" min="1" value={qtyAction} onChange={(e) => setQtyAction(e.target.value)} autoFocus />
          {actionMode === 'restock' && activeItem.buy > 0 && (
            <label className="fee-check-row">
              <input type="checkbox" checked={recordExpense} onChange={(e) => setRecordExpense(e.target.checked)} />
              <span>Record {formatMoney(activeItem.buy * (parseInt(qtyAction || '0', 10) || 0), 'KES')} spent</span>
            </label>
          )}
          {errMsg && <div className="error-box" role="alert">{errMsg}</div>}
          <div className="two-col-grid">
            <BigButton type="button" variant="neutral" onClick={() => { setActiveItem(null); setActionMode(null); }}>Cancel</BigButton>
            <BigButton type="submit" variant={actionMode === 'sell' ? 'in' : 'primary'}>
              {actionMode === 'sell' ? 'Confirm Sale' : 'Save Restock'}
            </BigButton>
          </div>
        </form>
      ) : adding ? (
        <form onSubmit={handleAddItem}>
          <h2 className="section-title">Add Shop Item</h2>
          <label className="field-label" htmlFor="st-name">Item Name</label>
          <input id="st-name" className="big-input" type="text" placeholder="e.g. 2kg Sugar" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <label className="field-label" htmlFor="st-buy">Buying Price (KES)</label>
          <input id="st-buy" className="big-input" type="text" inputMode="decimal" placeholder="e.g. 280" value={buyInput} onChange={(e) => setBuyInput(e.target.value)} />
          <label className="field-label" htmlFor="st-sell">Selling Price (KES)</label>
          <input id="st-sell" className="big-input" type="text" inputMode="decimal" placeholder="e.g. 320" value={sellInput} onChange={(e) => setSellInput(e.target.value)} />
          <div className="two-col-grid">
            <div>
              <label className="field-label" htmlFor="st-qty">Qty in Shop</label>
              <input id="st-qty" className="big-input" type="number" min="0" value={qtyInput} onChange={(e) => setQtyInput(e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="st-min">Alert Below</label>
              <input id="st-min" className="big-input" type="number" min="0" value={minInput} onChange={(e) => setMinInput(e.target.value)} />
            </div>
          </div>
          {errMsg && <div className="error-box" role="alert">{errMsg}</div>}
          <div className="two-col-grid">
            <BigButton type="button" variant="neutral" onClick={() => setAdding(false)}>Cancel</BigButton>
            <BigButton type="submit" variant="primary">Save Item</BigButton>
          </div>
        </form>
      ) : (
        <>
          <BigButton variant="primary" onClick={() => { setAdding(true); setErrMsg(''); }}>
            + Add Shop Item
          </BigButton>
          <h2 className="section-title">Items ({ov.items.length})</h2>
          {ov.items.length === 0 ? (
            <p className="empty-ledger">Add your top shop items here for 1-tap selling and true profit tracking.</p>
          ) : (
            <div className="welcome-stack">
              {ov.items.map((item) => {
                const isLow = item.qty <= item.minQty;
                return (
                  <div key={item.id} className={`stock-item-card ${isLow ? 'stock-item-low' : ''}`}>
                    <div className="stock-item-top">
                      <div>
                        <div className="col-cat">{item.name}</div>
                        <div className="col-note">
                          Sell: {formatMoney(item.sell, 'KES')} · Profit/unit: {formatMoney(item.sell - item.buy, 'KES')}
                        </div>
                      </div>
                      <span className={`qty-pill ${isLow ? 'deni-overdue-pill' : ''}`}>
                        {item.qty === 0 ? 'Out (0)' : `${item.qty} left`}
                      </span>
                    </div>
                    <div className="two-col-grid">
                      <button
                        type="button"
                        className="filter-btn filter-btn-active"
                        onClick={() => { setActiveItem(item); setActionMode('sell'); setQtyAction('1'); setErrMsg(''); }}
                      >
                        Sell 1+
                      </button>
                      <button
                        type="button"
                        className="filter-btn"
                        onClick={() => { setActiveItem(item); setActionMode('restock'); setQtyAction('5'); setErrMsg(''); }}
                      >
                        + Restock
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
