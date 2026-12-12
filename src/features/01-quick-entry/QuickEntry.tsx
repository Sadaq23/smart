import { useEffect, useState, type FormEvent } from 'react';
import { t, type Lang } from '../../core/i18n/dict';
import { formatMoney } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import { getCategories, getCategoryLabel } from './categories';
import {
  restoreDeletedEntry,
  saveQuickEntry,
  softDeleteEntry,
  type SavedEntry,
} from './entry.service';

interface QuickEntryProps {
  bucket: 0 | 1;
  lang: Lang;
  onDataChanged: (savedKind?: 0 | 1) => void;
}

export function QuickEntry({ bucket, lang, onDataChanged }: QuickEntryProps) {
  const [kind, setKind] = useState<0 | 1 | null>(null);
  const [method, setMethod] = useState<0 | 1>(0);
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState('');
  const [tapKey, setTapKey] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [undoItem, setUndoItem] = useState<{ entry: SavedEntry; mode: 'saved' | 'deleted' } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setKind(null);
    setErrorMsg('');
    setUndoItem(null);
  }, [bucket]);

  useEffect(() => {
    if (!undoItem) return;
    const timer = setTimeout(() => setUndoItem(null), 6000);
    return () => clearTimeout(timer);
  }, [undoItem]);

  function openForm(selectedKind: 0 | 1) {
    const defaults = getCategories(selectedKind, bucket);
    setKind(selectedKind);
    setCategoryId(defaults[0]?.id ?? null);
    setAmountInput('');
    setNote('');
    setShowNote(false);
    setErrorMsg('');
    setTapKey(`tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (kind === null || categoryId === null || busy) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const saved = await saveQuickEntry({
        kind, bucket, method, amountInput, categoryId, note, idempotencyKey: tapKey,
      });
      setUndoItem({ entry: saved, mode: 'saved' });
      setKind(null);
      setAmountInput('');
      setNote('');
      onDataChanged(saved.k);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setErrorMsg(
        code === 'ERR_MONEY_INVALID' || code === 'ERR_ENTRY_POSITIVE_ONLY'
          ? 'Please enter an amount greater than 0 (e.g. 500).'
          : 'Could not save. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo() {
    if (!undoItem || busy) return;
    setBusy(true);
    try {
      if (undoItem.mode === 'saved') {
        await softDeleteEntry(undoItem.entry.id);
        setUndoItem({ entry: undoItem.entry, mode: 'deleted' });
      } else {
        await restoreDeletedEntry(undoItem.entry.id);
        setUndoItem(null);
      }
      onDataChanged();
    } finally {
      setBusy(false);
    }
  }

  const categories = kind !== null ? getCategories(kind, bucket) : [];

  return (
    <section className="card" aria-label="Quick Entry">
      {undoItem && (
        <div className="undo-box" role="status">
          <p className="undo-text">
            {undoItem.mode === 'saved' ? 'Saved: ' : 'Removed to Trash: '}
            <strong>{undoItem.entry.k === 1 ? 'IN' : 'OUT'}</strong>{' '}
            {formatMoney(undoItem.entry.a, 'KES')} ({getCategoryLabel(undoItem.entry.c)})
          </p>
          <BigButton variant="neutral" onClick={handleUndo} disabled={busy}>
            {undoItem.mode === 'saved' ? t('undo', lang) : t('restore', lang)}
          </BigButton>
        </div>
      )}

      {kind === null ? (
        <div className="two-col-grid action-row-top">
          <BigButton variant="in" onClick={() => openForm(1)}>
            {t('moneyIn', lang)}
          </BigButton>
          <BigButton variant="out" onClick={() => openForm(0)}>
            {t('moneyOut', lang)}
          </BigButton>
        </div>
      ) : (
        <form onSubmit={handleSave} className="entry-form">
          <h2 className="section-title">
            {kind === 1 ? t('moneyIn', lang) : t('moneyOut', lang)}
          </h2>

          <div className="two-col-grid">
            <button
              type="button"
              className={`filter-btn ${method === 0 ? 'filter-btn-active' : ''}`}
              onClick={() => setMethod(0)}
            >
              {t('cash', lang)}
            </button>
            <button
              type="button"
              className={`filter-btn ${method === 1 ? 'filter-btn-active' : ''}`}
              onClick={() => setMethod(1)}
            >
              {t('mpesa', lang)}
            </button>
          </div>

          <label className="field-label" htmlFor="tx-amount">How much? (KES)</label>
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

          {!showNote ? (
            <button type="button" className="text-link-btn" onClick={() => setShowNote(true)}>
              + Add Short Note (Optional)
            </button>
          ) : (
            <>
              <label className="field-label" htmlFor="tx-note">Short Note</label>
              <input
                id="tx-note"
                className="big-input"
                type="text"
                maxLength={120}
                placeholder="e.g. Sugar, KPLC"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </>
          )}

          {errorMsg && <div className="error-box" role="alert">{errorMsg}</div>}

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
