import { useEffect, useState, type FormEvent } from 'react';
import { formatMoney } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import {
  formatCloseReportText,
  getDailyCloseReport,
  reconcileCash,
  saveDailyCloseSnapshot,
  type CashReconcileResult,
  type DailyCloseReport,
} from './closeDay.service';

interface DailyClosePanelProps {
  bucket: 0 | 1;
  refreshTick: number;
}

export function DailyClosePanel({ bucket, refreshTick }: DailyClosePanelProps) {
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<DailyCloseReport | null>(null);
  const [countedInput, setCountedInput] = useState('');
  const [checkResult, setCheckResult] = useState<CashReconcileResult | null>(null);
  const [errMsg, setErrMsg] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    getDailyCloseReport(bucket).then(setReport).catch(() => {});
  }, [bucket, refreshTick, open]);

  async function handleCheckCash(e: FormEvent) {
    e.preventDefault();
    if (!report) return;
    setErrMsg('');
    try {
      const res = reconcileCash(report.allTimeCashDrawer, countedInput);
      setCheckResult(res);
      await saveDailyCloseSnapshot(bucket, report.dateKey, res);
      setReport(await getDailyCloseReport(bucket));
    } catch {
      setErrMsg('Enter cash amount counted (0 or more).');
    }
  }

  async function handleShare() {
    if (!report) return;
    const text = formatCloseReportText(report);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert(text);
    }
  }

  if (!open) {
    return (
      <section className="card no-print" aria-label="Daily Close">
        <BigButton variant="primary" onClick={() => setOpen(true)}>
          {bucket === 0 ? 'Close Shop & Daily Report' : 'Daily Summary & Print'}
        </BigButton>
      </section>
    );
  }

  if (!report) return null;

  return (
    <section className="card print-area" aria-label="Daily Close Report">
      <div className="budget-header no-print">
        <h2 className="section-title">
          {bucket === 0 ? 'Close Shop Check' : 'Daily Summary'} ({report.dateKey})
        </h2>
        <button type="button" className="mini-action-btn" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>

      <h2 className="print-only-title">
        Smart Ledger — {bucket === 0 ? 'Shop Daily Close' : 'Personal Daily Summary'} ({report.dateKey})
      </h2>

      <div className="status-row">
        <span>Cash In Today</span>
        <span className="text-in">{formatMoney(report.todayCashIn, 'KES')}</span>
      </div>
      <div className="status-row">
        <span>Cash Out Today</span>
        <span className="text-out">{formatMoney(report.todayCashOut, 'KES')}</span>
      </div>
      <div className="status-row">
        <span>Expected Cash Drawer</span>
        <span>{formatMoney(report.allTimeCashDrawer, 'KES')}</span>
      </div>
      <div className="status-row">
        <span>M-Pesa Net Today</span>
        <span>{formatMoney(report.todayMpesaNet, 'KES')}</span>
      </div>
      {bucket === 0 && (
        <>
          <div className="status-row">
            <span>Deni Given Today</span>
            <span className="text-out">{formatMoney(report.deniGivenToday, 'KES')}</span>
          </div>
          <div className="status-row">
            <span>{report.hasStock ? 'True Profit Today' : 'Net Today'}</span>
            <span className={report.todayTrueProfit >= 0 ? 'text-in' : 'text-out'}>
              {formatMoney(report.todayTrueProfit, 'KES')}
            </span>
          </div>
        </>
      )}

      {report.closedSnapshot && !checkResult && (
        <div className="undo-box">
          Closed today: Counted {formatMoney(report.closedSnapshot.countedMinor, 'KES')}{' '}
          (Diff: {formatMoney(report.closedSnapshot.diffMinor, 'KES')})
        </div>
      )}

      <form onSubmit={handleCheckCash} className="no-print entry-form">
        <label className="field-label" htmlFor="cash-counted">
          Count Cash in Drawer Now (KES)
        </label>
        <input
          id="cash-counted"
          className="big-input"
          type="text"
          inputMode="decimal"
          placeholder="e.g. 2500"
          value={countedInput}
          onChange={(e) => setCountedInput(e.target.value)}
        />
        {errMsg && <div className="error-box" role="alert">{errMsg}</div>}
        <div className="backup-actions">
          <BigButton type="submit" variant="primary">Check &amp; Close Day</BigButton>
        </div>
      </form>

      {checkResult && (
        <div
          className={
            checkResult.status === 'match'
              ? 'undo-box'
              : checkResult.status === 'short'
                ? 'error-box'
                : 'info-box'
          }
          role="status"
        >
          {checkResult.status === 'match' && 'Exact Match ✓ Your Cash Drawer balances!'}
          {checkResult.status === 'short' &&
            `Short by ${formatMoney(checkResult.absDiffMinor, 'KES')} — check unrecorded expenses.`}
          {checkResult.status === 'over' &&
            `Extra ${formatMoney(checkResult.absDiffMinor, 'KES')} — check unrecorded cash sales.`}
        </div>
      )}

      <div className="two-col-grid no-print">
        <BigButton variant="neutral" onClick={handleShare}>
          {copied ? 'Copied!' : 'WhatsApp Copy'}
        </BigButton>
        <BigButton variant="neutral" onClick={() => window.print()}>
          Print / PDF
        </BigButton>
      </div>
    </section>
  );
}
