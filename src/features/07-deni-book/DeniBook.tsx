import { useEffect, useState, type FormEvent } from 'react';
import type { Lang } from '../../core/i18n/dict';
import { formatMoney, fromMinorUnits } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import {
  addCustomer,
  buildWhatsappReminderUrl,
  getDeniOverview,
  recordDeniEntry,
  undoDeniEntry,
  type CustomerSummary,
  type DeniOverview,
} from './deni.service';

interface DeniBookProps {
  bucket: 0 | 1;
  lang: Lang;
  refreshTick: number;
  onDataChanged: () => void;
}

export function DeniBook({ bucket, lang, refreshTick, onDataChanged }: DeniBookProps) {
  const [overview, setOverview] = useState<DeniOverview>({
    totalOwedMinor: 0, overdueCount: 0, customers: [],
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [addingCust, setAddingCust] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [entryKind, setEntryKind] = useState<0 | 1 | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<0 | 1>(0);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [lastAction, setLastAction] = useState<{ logId: number; linkedTxId?: number } | null>(null);

  useEffect(() => {
    getDeniOverview(bucket).then(setOverview).catch(() => {});
  }, [bucket, refreshTick]);

  const selected: CustomerSummary | undefined = overview.customers.find((c) => c.id === selectedId);

  async function handleAddCustomer(e: FormEvent) {
    e.preventDefault();
    setErrMsg('');
    try {
      const id = await addCustomer(custName, custPhone, bucket);
      setCustName('');
      setCustPhone('');
      setAddingCust(false);
      setSelectedId(id);
      onDataChanged();
    } catch {
      setErrMsg('Please enter customer name.');
    }
  }

  async function handleSaveEntry(e: FormEvent) {
    e.preventDefault();
    if (!selected || entryKind === null) return;
    setErrMsg('');
    try {
      const res = await recordDeniEntry({
        customerId: selected.id,
        kind: entryKind,
        amountInput,
        method,
        dueDateStr: dueDate || undefined,
        note,
      });
      setLastAction(res);
      setEntryKind(null);
      setAmountInput('');
      setDueDate('');
      setNote('');
      onDataChanged();
    } catch {
      setErrMsg('Please enter an amount greater than 0.');
    }
  }

  async function handleUndo() {
    if (!lastAction) return;
    await undoDeniEntry(lastAction.logId, lastAction.linkedTxId);
    setLastAction(null);
    onDataChanged();
  }

  if (selected) {
    const waUrl = buildWhatsappReminderUrl(selected.name, selected.phone, selected.owedMinor, lang);
    return (
      <section className="card" aria-label="Customer Deni Detail">
        <div className="budget-header">
          <div>
            <h2 className="section-title">{selected.name}</h2>
            {selected.phone && <div className="col-note">{selected.phone}</div>}
          </div>
          <button
            type="button"
            className="mini-action-btn"
            onClick={() => { setSelectedId(null); setEntryKind(null); setErrMsg(''); }}
          >
            Back
          </button>
        </div>

        <div className="balance-hero">
          <span className="balance-caption">Balance Owed</span>
          <span className={`balance-amount ${selected.owedMinor > 0 ? 'text-out' : 'text-in'}`}>
            {selected.owedMinor > 0 ? formatMoney(selected.owedMinor, 'KES') : 'Settled ✓'}
          </span>
        </div>

        {lastAction && (
          <div className="undo-box" role="status">
            <p className="undo-text">Recorded cleanly.</p>
            <BigButton variant="neutral" onClick={handleUndo}>Undo Last</BigButton>
          </div>
        )}

        {entryKind === null ? (
          <div className="welcome-stack split-top">
            <div className="two-col-grid action-row-top">
              <BigButton variant="out" onClick={() => { setEntryKind(0); setAmountInput(''); setErrMsg(''); }}>
                + Gave Credit
              </BigButton>
              <BigButton
                variant="in"
                onClick={() => {
                  setEntryKind(1);
                  setAmountInput(selected.owedMinor > 0 ? String(fromMinorUnits(selected.owedMinor)) : '');
                  setErrMsg('');
                }}
              >
                ✓ Got Paid
              </BigButton>
            </div>
            {waUrl && (
              <a className="big-btn btn-primary file-pick-btn deni-wa-link" href={waUrl} target="_blank" rel="noopener noreferrer">
                Send WhatsApp Reminder
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveEntry} className="entry-form">
            <h3 className="section-title">{entryKind === 0 ? 'Gave Goods on Credit' : 'Customer Paid Back'}</h3>
            {entryKind === 1 && (
              <div className="two-col-grid">
                <button type="button" className={`filter-btn ${method === 0 ? 'filter-btn-active' : ''}`} onClick={() => setMethod(0)}>Cash</button>
                <button type="button" className={`filter-btn ${method === 1 ? 'filter-btn-active' : ''}`} onClick={() => setMethod(1)}>M-Pesa</button>
              </div>
            )}
            <label className="field-label" htmlFor="deni-amt">Amount (KES)</label>
            <input id="deni-amt" className="big-input" type="text" inputMode="decimal" value={amountInput} onChange={(e) => setAmountInput(e.target.value)} autoFocus />
            {entryKind === 0 && (
              <>
                <label className="field-label" htmlFor="deni-due">Due Date (Optional)</label>
                <input id="deni-due" className="big-input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </>
            )}
            <label className="field-label" htmlFor="deni-note">Item / Note (Optional)</label>
            <input id="deni-note" className="big-input" type="text" placeholder="e.g. 2kg Sugar, Cooking Oil" value={note} onChange={(e) => setNote(e.target.value)} />
            {errMsg && <div className="error-box" role="alert">{errMsg}</div>}
            <div className="two-col-grid">
              <BigButton type="button" variant="neutral" onClick={() => setEntryKind(null)}>Cancel</BigButton>
              <BigButton type="submit" variant={entryKind === 1 ? 'in' : 'out'}>Save</BigButton>
            </div>
          </form>
        )}

        <h3 className="section-title">History</h3>
        {selected.logs.length === 0 ? (
          <p className="empty-ledger">No credit entries yet.</p>
        ) : (
          selected.logs.map((l) => (
            <div key={l.id} className="status-row">
              <span>
                {new Date(l.t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — {l.k === 0 ? 'Credit' : 'Paid'}
                {l.n ? ` (${l.n})` : ''}
              </span>
              <span className={l.k === 0 ? 'text-out' : 'text-in'}>
                {l.k === 0 ? '+' : '-'}{formatMoney(l.a, 'KES')}
              </span>
            </div>
          ))
        )}
      </section>
    );
  }

  return (
    <section className="card" aria-label="Deni Credit Book">
      <div className="balance-hero">
        <span className="balance-caption">Total Deni Owed to Shop</span>
        <span className={`balance-amount ${overview.totalOwedMinor > 0 ? 'text-out' : 'text-in'}`}>
          {formatMoney(overview.totalOwedMinor, 'KES')}
        </span>
        {overview.overdueCount > 0 && (
          <span className="deni-overdue-pill">{overview.overdueCount} Overdue</span>
        )}
      </div>

      <div className="backup-actions">
        {!addingCust ? (
          <BigButton variant="primary" onClick={() => { setAddingCust(true); setErrMsg(''); }}>
            + Add Credit Customer
          </BigButton>
        ) : (
          <form onSubmit={handleAddCustomer}>
            <label className="field-label" htmlFor="cust-name">Customer Name</label>
            <input id="cust-name" className="big-input" type="text" placeholder="e.g. Mama Njeri" value={custName} onChange={(e) => setCustName(e.target.value)} autoFocus />
            <label className="field-label" htmlFor="cust-phone">Phone (For WhatsApp Reminder)</label>
            <input id="cust-phone" className="big-input" type="tel" placeholder="e.g. 0722000111" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} />
            {errMsg && <div className="error-box" role="alert">{errMsg}</div>}
            <div className="two-col-grid">
              <BigButton type="button" variant="neutral" onClick={() => setAddingCust(false)}>Cancel</BigButton>
              <BigButton type="submit" variant="primary">Save Customer</BigButton>
            </div>
          </form>
        )}
      </div>

      <h2 className="section-title">Customers</h2>
      {overview.customers.length === 0 ? (
        <p className="empty-ledger">No credit customers added yet.</p>
      ) : (
        <div className="welcome-stack">
          {overview.customers.map((c) => (
            <button key={c.id} type="button" className="deni-cust-row" onClick={() => { setSelectedId(c.id); setLastAction(null); }}>
              <div>
                <div className="col-cat">{c.name}</div>
                {c.isOverdue && <span className="deni-overdue-pill">Overdue</span>}
              </div>
              <span className={c.owedMinor > 0 ? 'text-out col-num' : 'text-in col-num'}>
                {c.owedMinor > 0 ? formatMoney(c.owedMinor, 'KES') : 'Settled ✓'}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
