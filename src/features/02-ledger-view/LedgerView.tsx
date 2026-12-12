import { useEffect, useState } from 'react';
import { formatMoney } from '../../core/money/money';
import { getCategoryLabel } from '../01-quick-entry/categories';
import { softDeleteEntry } from '../01-quick-entry/entry.service';
import { getLedgerSummary, type LedgerFilter, type LedgerSummary } from './ledger.service';

interface LedgerViewProps {
  bucket: 0 | 1;
  refreshTick: number;
  onDataChanged: () => void;
}

function formatShortTime(epochSec: number): string {
  const d = new Date(epochSec * 1000);
  return (
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
    ' ' +
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
  );
}

export function LedgerView({ bucket, refreshTick, onDataChanged }: LedgerViewProps) {
  const [filter, setFilter] = useState<LedgerFilter>('today');
  const [summary, setSummary] = useState<LedgerSummary>({
    totalIn: 0, totalOut: 0, netBalance: 0, allTimeBalance: 0,
    cashBalance: 0, mpesaBalance: 0, rows: [],
  });

  useEffect(() => {
    getLedgerSummary(bucket, filter).then(setSummary).catch(() => {});
  }, [bucket, filter, refreshTick]);

  async function handleRemove(id: number) {
    await softDeleteEntry(id);
    onDataChanged();
  }

  return (
    <section className="card" aria-label="Simple Ledger">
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

      {summary.rows.length === 0 ? (
        <p className="empty-ledger">No entries for this period yet.</p>
      ) : (
        <div className="ledger-table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Item</th>
                <th>In / Out</th>
                <th>Bal</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={row.id}>
                  <td className="col-date">{formatShortTime(row.t)}</td>
                  <td>
                    <div className="col-cat">
                      {getCategoryLabel(row.c)}{' '}
                      <span className="method-pill">{(row.m ?? 0) === 1 ? 'M-Pesa' : 'Cash'}</span>
                    </div>
                    {row.n && <div className="col-note">{row.n}</div>}
                  </td>
                  <td className={row.k === 1 ? 'text-in col-num' : 'text-out col-num'}>
                    {row.k === 1 ? '+' : '-'}{formatMoney(row.a, 'KES')}
                  </td>
                  <td className="col-num">{formatMoney(row.runningBalance, 'KES')}</td>
                  <td>
                    <button
                      type="button"
                      className="trash-icon-btn"
                      aria-label="Move to Trash"
                      onClick={() => handleRemove(row.id)}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
