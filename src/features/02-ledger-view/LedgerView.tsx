import { useEffect, useState } from 'react';
import { formatMoney } from '../../core/money/money';
import { getCategoryLabel } from '../01-quick-entry/categories';
import {
  getLedgerSummary,
  type LedgerFilter,
  type LedgerSummary,
} from './ledger.service';

interface LedgerViewProps {
  bucket: 0 | 1;
  refreshTick: number;
}

function formatShortTime(epochSec: number): string {
  const d = new Date(epochSec * 1000);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
    ' ' +
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function LedgerView({ bucket, refreshTick }: LedgerViewProps) {
  const [filter, setFilter] = useState<LedgerFilter>('today');
  const [summary, setSummary] = useState<LedgerSummary>({
    totalIn: 0,
    totalOut: 0,
    netBalance: 0,
    allTimeBalance: 0,
    rows: [],
  });

  useEffect(() => {
    getLedgerSummary(bucket, filter).then(setSummary).catch(() => {});
  }, [bucket, filter, refreshTick]);

  const modeLabel = bucket === 0 ? 'Business' : 'Personal';

  return (
    <section className="card" aria-label="Ledger and Balance">
      <div className="balance-hero">
        <span className="balance-caption">{modeLabel} Balance Left</span>
        <span
          className={`balance-amount ${
            summary.allTimeBalance >= 0 ? 'text-in' : 'text-out'
          }`}
        >
          {formatMoney(summary.allTimeBalance, 'KES')}
        </span>
      </div>

      <div className="filter-bar" role="tablist" aria-label="Time Filter">
        {(['today', 'week', 'month'] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            className={`filter-btn ${filter === f ? 'filter-btn-active' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f === 'today' ? 'Today' : f === 'week' ? '7 Days' : 'This Month'}
          </button>
        ))}
      </div>

      <div className="summary-grid">
        <div className="summary-box">
          <span className="summary-label">Money In</span>
          <span className="summary-val text-in">{formatMoney(summary.totalIn, 'KES')}</span>
        </div>
        <div className="summary-box">
          <span className="summary-label">Money Out</span>
          <span className="summary-val text-out">{formatMoney(summary.totalOut, 'KES')}</span>
        </div>
      </div>

      <h2 className="section-title">Simple Ledger</h2>

      {summary.rows.length === 0 ? (
        <p className="empty-ledger">No {modeLabel.toLowerCase()} entries for this period yet.</p>
      ) : (
        <div className="ledger-table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Item</th>
                <th>In / Out</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={row.id}>
                  <td className="col-date">{formatShortTime(row.t)}</td>
                  <td>
                    <div className="col-cat">{getCategoryLabel(row.c)}</div>
                    {row.n && <div className="col-note">{row.n}</div>}
                  </td>
                  <td className={row.k === 1 ? 'text-in col-num' : 'text-out col-num'}>
                    {row.k === 1 ? '+' : '-'}
                    {formatMoney(row.a, 'KES')}
                  </td>
                  <td className="col-num">{formatMoney(row.runningBalance, 'KES')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
