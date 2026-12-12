import { useState } from 'react';
import { addMoney, formatMoney } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import { getCategories } from '../01-quick-entry/categories';
import {
  confirmPendingMpesa,
  ignorePendingMpesa,
  type PendingMpesaItem,
} from './autoMpesa.service';

interface MpesaQueueDrawerProps {
  items: PendingMpesaItem[];
  defaultBucket: 0 | 1;
  onConfirmed: (kind: 0 | 1) => void;
  onIgnored: () => void;
  onClose: () => void;
}

export function MpesaQueueDrawer({
  items, defaultBucket, onConfirmed, onIgnored, onClose,
}: MpesaQueueDrawerProps) {
  const current = items[0];
  const initialBucket = current?.rememberedBucket ?? defaultBucket;
  const [bucket, setBucket] = useState<0 | 1>(initialBucket);
  const [categoryId, setCategoryId] = useState<number>(
    current?.rememberedCategoryId ?? current?.parsed.suggestedCategoryId ?? 1
  );
  const [includeFee, setIncludeFee] = useState(true);
  const [busy, setBusy] = useState(false);

  if (!current) return null;

  const categories = getCategories(current.parsed.kind, bucket);
  const effectiveCat = categories.some((c) => c.id === categoryId)
    ? categoryId
    : (categories[0]?.id ?? 1);

  const totalMinor =
    includeFee && current.parsed.kind === 0
      ? addMoney(current.parsed.amountMinor, current.parsed.feeMinor)
      : current.parsed.amountMinor;

  async function handleConfirm() {
    setBusy(true);
    try {
      const kind = await confirmPendingMpesa(current, {
        bucket,
        categoryId: effectiveCat,
        includeFee,
      });
      onConfirmed(kind);
    } finally {
      setBusy(false);
    }
  }

  async function handleIgnore() {
    setBusy(true);
    try {
      await ignorePendingMpesa(current.id);
      onIgnored();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card budget-card-warn" aria-label="Review M-Pesa Alerts">
      <div className="budget-header">
        <h2 className="section-title">New M-Pesa ({items.length} left)</h2>
        <button type="button" className="mini-action-btn" onClick={onClose}>Hide</button>
      </div>

      <div className="status-row">
        <span>{current.parsed.kind === 1 ? 'MONEY IN' : 'MONEY OUT'}</span>
        <span className={current.parsed.kind === 1 ? 'text-in' : 'text-out'}>
          {formatMoney(totalMinor, 'KES')}
        </span>
      </div>
      <div className="status-row">
        <span>{current.parsed.code}</span>
        <span>{current.parsed.party}</span>
      </div>

      {current.parsed.kind === 0 && current.parsed.feeMinor > 0 && (
        <label className="fee-check-row">
          <input type="checkbox" checked={includeFee} onChange={(e) => setIncludeFee(e.target.checked)} />
          <span>Include M-Pesa fee ({formatMoney(current.parsed.feeMinor, 'KES')})</span>
        </label>
      )}

      <p className="field-label">Record Under:</p>
      <div className="two-col-grid">
        <button type="button" className={`filter-btn ${bucket === 0 ? 'filter-btn-active' : ''}`} onClick={() => setBucket(0)}>My Shop</button>
        <button type="button" className={`filter-btn ${bucket === 1 ? 'filter-btn-active' : ''}`} onClick={() => setBucket(1)}>My Home</button>
      </div>

      <p className="field-label">Category</p>
      <div className="cat-grid">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`cat-btn ${effectiveCat === cat.id ? 'cat-btn-active' : ''}`}
            onClick={() => setCategoryId(cat.id)}
          >
            {effectiveCat === cat.id ? `✓ ${cat.label}` : cat.label}
          </button>
        ))}
      </div>

      <div className="two-col-grid">
        <BigButton variant="neutral" onClick={handleIgnore} disabled={busy}>Ignore</BigButton>
        <BigButton variant={current.parsed.kind === 1 ? 'in' : 'out'} onClick={handleConfirm} disabled={busy}>
          {busy ? 'Saving...' : 'Confirm & Save'}
        </BigButton>
      </div>
    </section>
  );
}
