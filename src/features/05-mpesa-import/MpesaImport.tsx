import { useEffect, useState } from 'react';
import { addMoney, formatMoney } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import { getCategories } from '../01-quick-entry/categories';
import { parseMpesaSms, type ParsedMpesa } from './mpesaParser';
import { saveParsedMpesa } from './mpesa.service';

interface MpesaImportProps {
  bucket: 0 | 1;
  onDataChanged: (savedKind?: 0 | 1) => void;
}

export function MpesaImport({ bucket, onDataChanged }: MpesaImportProps) {
  const [open, setOpen] = useState(false);
  const [rawSms, setRawSms] = useState('');
  const [parsed, setParsed] = useState<ParsedMpesa | null>(null);
  const [categoryId, setCategoryId] = useState<number>(1);
  const [includeFee, setIncludeFee] = useState(true);
  const [errMsg, setErrMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Support PWA Share Target (?shared_text=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('shared_text');
    if (shared) {
      setOpen(true);
      tryParse(shared, bucket);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [bucket]);

  useEffect(() => {
    setParsed(null);
    setErrMsg('');
    setOkMsg('');
  }, [bucket]);

  function tryParse(text: string, activeBucket: 0 | 1) {
    setRawSms(text);
    setErrMsg('');
    setOkMsg('');
    try {
      const res = parseMpesaSms(text, activeBucket);
      setParsed(res);
      setCategoryId(res.suggestedCategoryId);
      setIncludeFee(true);
    } catch {
      setParsed(null);
      setErrMsg('Not a valid M-Pesa confirmation message. Copy the full M-Pesa SMS.');
    }
  }

  async function handlePasteFromClipboard() {
    setErrMsg('');
    setOkMsg('');
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setErrMsg('Your clipboard is empty. Copy an M-Pesa SMS first.');
        return;
      }
      setOpen(true);
      tryParse(text, bucket);
    } catch {
      setOpen(true);
      setErrMsg('Tap inside the box below and hold to Paste your M-Pesa SMS.');
    }
  }

  async function handleSaveParsed() {
    if (!parsed) return;
    setBusy(true);
    setErrMsg('');
    try {
      await saveParsedMpesa(parsed, { bucket, categoryId, includeFee });
      setOkMsg(`Saved ${parsed.code} (${parsed.party})!`);
      setParsed(null);
      setRawSms('');
      onDataChanged(parsed.kind);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ERR_MPESA_DUPLICATE') {
        setErrMsg(`Already saved! Receipt ${parsed.code} is already in your ledger.`);
      } else {
        setErrMsg('Could not save this M-Pesa message.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <section className="card" aria-label="Import M-Pesa SMS">
        <BigButton variant="primary" onClick={handlePasteFromClipboard}>
          Paste M-Pesa SMS (Auto-Fill)
        </BigButton>
      </section>
    );
  }

  const categories = parsed ? getCategories(parsed.kind, bucket) : [];
  const finalTotal = parsed
    ? includeFee && parsed.kind === 0
      ? addMoney(parsed.amountMinor, parsed.feeMinor)
      : parsed.amountMinor
    : 0;

  return (
    <section className="card" aria-label="M-Pesa Import">
      <div className="budget-header">
        <h2 className="section-title">Import M-Pesa SMS</h2>
        <button type="button" className="mini-action-btn" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>

      <BigButton variant="neutral" onClick={handlePasteFromClipboard}>
        Paste Copied M-Pesa SMS
      </BigButton>

      <label className="field-label" htmlFor="mpesa-box">
        Or paste message here:
      </label>
      <textarea
        id="mpesa-box"
        className="big-textarea"
        rows={3}
        placeholder="Paste M-Pesa confirmation SMS..."
        value={rawSms}
        onChange={(e) => {
          setRawSms(e.target.value);
          if (e.target.value.trim().length > 20) {
            tryParse(e.target.value, bucket);
          } else {
            setParsed(null);
            setErrMsg('');
          }
        }}
      />

      {okMsg && (
        <div className="undo-box" role="status">
          {okMsg}
        </div>
      )}

      {errMsg && (
        <div className="error-box" role="alert">
          {errMsg}
        </div>
      )}

      {parsed && (
        <div className="mpesa-preview">
          <div className="status-row">
            <span>Type</span>
            <span className={parsed.kind === 1 ? 'text-in' : 'text-out'}>
              {parsed.kind === 1 ? 'MONEY IN' : 'MONEY OUT'}
            </span>
          </div>
          <div className="status-row">
            <span>Receipt / Name</span>
            <span>
              {parsed.code} — {parsed.party}
            </span>
          </div>
          <div className="status-row">
            <span>Total to Record</span>
            <span>{formatMoney(finalTotal, 'KES')}</span>
          </div>

          {parsed.kind === 0 && parsed.feeMinor > 0 && (
            <label className="fee-check-row">
              <input
                type="checkbox"
                checked={includeFee}
                onChange={(e) => setIncludeFee(e.target.checked)}
              />
              <span>Include M-Pesa fee ({formatMoney(parsed.feeMinor, 'KES')})</span>
            </label>
          )}

          <p className="field-label">Confirm Category</p>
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

          <div className="backup-actions">
            <BigButton
              variant={parsed.kind === 1 ? 'in' : 'out'}
              onClick={handleSaveParsed}
              disabled={busy}
            >
              {busy ? 'Saving...' : 'Confirm & Save M-Pesa'}
            </BigButton>
          </div>
        </div>
      )}
    </section>
  );
}
