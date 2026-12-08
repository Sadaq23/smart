import { useEffect, useState, type FormEvent } from 'react';
import { formatMoney } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import { getCategories, getCategoryLabel } from './categories';
import {
  getTodayEntryCount,
  saveQuickEntry,
  undoQuickEntry,
  type SavedEntry,
} from './entry.service';

interface QuickEntryProps {
  bucket: 0 | 1;
  onDataChanged: (savedKind?: 0 | 1) => void;
}

export function QuickEntry({ bucket, onDataChanged }: QuickEntryProps) {
  const [kind, setKind] = useState<0 | 1 | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastSaved, setLastSaved] = useState<SavedEntry | null>(null);
  const [undoBanner, setUndoBanner] = useState('');
  const [todayCount, setTodayCount] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setKind(null);
    setErrorMsg('');
    setLastSaved(null);
    setUndoBanner('');
    getTodayEntryCount(bucket).then(setTodayCount).catch(() => setTodayCount(0));
  }, [bucket]);

  function openForm(selectedKind: 0 | 1) {
    const defaults = getCategories(selectedKind, bucket);
    setKind(selectedKind);
    setCategoryId(defaults[0]?.id ?? null);
    setAmountInput('');
    setNote('');
    setErrorMsg('');
    setUndoBanner('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (kind === null || categoryId === null) return;

    setErrorMsg('');
    setBusy(true);
    try {
      const saved = await saveQuickEntry({
        kind,
        bucket,
        amountInput,
        categoryId,
        note,
      });
      setLastSaved(saved);
      setTodayCount(await getTodayEntryCount(bucket));
      setKind(null);
      setAmountInput('');
      setNote('');
      onDataChanged(saved.k);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'ERR_SAVE';
      if (code === 'ERR_MONEY_INVALID' || code === 'ERR_ENTRY_POSITIVE_ONLY') {
        setErrorMsg('Please enter an amount greater than 0 (e.g. 500).');
      } else {
        setErrorMsg('Could not save. Please check your entry and try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo() {
    if (!lastSaved) return;
    setBusy(true);
    try {
      const removed = await undoQuickEntry(lastSaved.id);
      if (removed) {
        setUndoBanner('Last entry was removed.');
        setLastSaved(null);
        setTodayCount(await getTodayEntryCount(bucket));
        onDataChanged();
      }
    } finally {
      setBusy(false);
    }
  }

  const categories = kind !== null ? getCategories(kind, bucket) : [];
  const modeLabel = bucket === 0 ? 'Business' : 'Personal';

  return (
    <section className="card" aria-label="Quick Entry">
      <div className="status-row">
        <span>{modeLabel} Entries Today</span>
        <span>{todayCount}</span>
      </div>

      {lastSaved && (
        <div className="undo-box" role="status">
          <p className="undo-text">
            Saved: <strong>{lastSaved.k === 1 ? 'IN' : 'OUT'}</strong>{' '}
            {formatMoney(lastSaved.a, 'KES')} ({getCategoryLabel(lastSaved.c)})
          </p>
          <BigButton variant="neutral" onClick={handleUndo} disabled={busy}>
            Undo Last Entry
          </BigButton>
        </div>
      )}

      {undoBanner && (
        <div className="info-box" role="status">
          {undoBanner}
        </div>
      )}

      {kind === null ? (
        <div className="two-col-grid">
          <BigButton variant="in" onClick={() => openForm(1)}>
            + Money In
          </BigButton>
          <BigButton variant="out" onClick={() => openForm(0)}>
            - Money Out
          </BigButton>
        </div>
      ) : (
        <form onSubmit={handleSave} className="entry-form">
          <h2 className="section-title">
            {modeLabel}: {kind === 1 ? 'Money In' : 'Money Out'}
          </h2>

          <label className="field-label" htmlFor="tx-amount">
            How much? (KES)
          </label>
          <input
            id="tx-amount"
            className="big-input"
            type="text"
            inputMode="decimal"
            placeholder="e.g. 500"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            autoFocus
          />

          <p className="field-label">Pick Category</p>
          <div className="cat-grid">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`cat-btn ${categoryId === cat.id ? 'cat-btn-active' : ''}`}
                onClick={() => setCategoryId(cat.id)}
              >
                {categoryId === cat.id ? `✓ ${cat.label}` : cat.label}
              </button>
            ))}
          </div>

          <label className="field-label" htmlFor="tx-note">
            Short Note (Optional)
          </label>
          <input
            id="tx-note"
            className="big-input"
            type="text"
            maxLength={120}
            placeholder={bucket === 0 ? 'e.g. Sugar, KPLC, Supplier' : 'e.g. Milk, Medicine'}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          {errorMsg && (
            <div className="error-box" role="alert">
              {errorMsg}
            </div>
          )}

          <div className="two-col-grid">
            <BigButton type="button" variant="neutral" onClick={() => setKind(null)}>
              Cancel
            </BigButton>
            <BigButton type="submit" variant={kind === 1 ? 'in' : 'out'} disabled={busy}>
              {busy ? 'Saving...' : 'Save'}
            </BigButton>
          </div>
        </form>
      )}
    </section>
  );
}
