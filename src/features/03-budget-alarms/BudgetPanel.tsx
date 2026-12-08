import { useEffect, useState, type FormEvent } from 'react';
import { formatMoney, fromMinorUnits } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import {
  clearBudgetRule,
  evaluateBudget,
  saveBudgetRule,
  type BudgetPeriod,
  type BudgetStatus,
} from './budget.service';

interface BudgetPanelProps {
  bucket: 0 | 1;
  refreshTick: number;
  onBudgetChanged: () => void;
}

function periodLabel(p: BudgetPeriod): string {
  return p === 'daily' ? 'Today' : p === 'weekly' ? '7 Days' : 'This Month';
}

export function BudgetPanel({ bucket, refreshTick, onBudgetChanged }: BudgetPanelProps) {
  const [status, setStatus] = useState<BudgetStatus | null>(null);
  const [editing, setEditing] = useState(false);
  const [limitInput, setLimitInput] = useState('');
  const [period, setPeriod] = useState<BudgetPeriod>('weekly');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    setEditing(false);
    setErrMsg('');
    evaluateBudget(bucket).then(setStatus).catch(() => setStatus(null));
  }, [bucket, refreshTick]);

  function openEditor() {
    if (status) {
      setLimitInput(String(fromMinorUnits(status.rule.limitMinor)));
      setPeriod(status.rule.period);
    } else {
      setLimitInput('');
      setPeriod('weekly');
    }
    setErrMsg('');
    setEditing(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setErrMsg('');
    try {
      await saveBudgetRule(bucket, limitInput, period);
      setEditing(false);
      setStatus(await evaluateBudget(bucket));
      onBudgetChanged();
    } catch {
      setErrMsg('Please enter a limit greater than 0 (e.g. 5000).');
    }
  }

  async function handleClear() {
    await clearBudgetRule(bucket);
    setEditing(false);
    setStatus(null);
    onBudgetChanged();
  }

  const modeLabel = bucket === 0 ? 'Business' : 'Personal';

  if (editing) {
    return (
      <section className="card" aria-label="Set Spending Limit">
        <h2 className="section-title">{modeLabel} Spending Limit</h2>
        <form onSubmit={handleSave}>
          <label className="field-label" htmlFor="budget-limit">
            Max Amount to Spend (KES)
          </label>
          <input
            id="budget-limit"
            className="big-input"
            type="text"
            inputMode="decimal"
            placeholder="e.g. 5000"
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            autoFocus
          />

          <p className="field-label">How Often?</p>
          <div className="filter-bar">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                className={`filter-btn ${period === p ? 'filter-btn-active' : ''}`}
                onClick={() => setPeriod(p)}
              >
                {periodLabel(p)}
              </button>
            ))}
          </div>

          {errMsg && (
            <div className="error-box" role="alert">
              {errMsg}
            </div>
          )}

          <div className="two-col-grid">
            <BigButton type="button" variant="neutral" onClick={() => setEditing(false)}>
              Cancel
            </BigButton>
            <BigButton type="submit" variant="primary">
              Save Limit
            </BigButton>
          </div>

          {status && (
            <div className="budget-clear-wrap">
              <BigButton type="button" variant="neutral" onClick={handleClear}>
                Remove Limit
              </BigButton>
            </div>
          )}
        </form>
      </section>
    );
  }

  if (!status) {
    return (
      <section className="card" aria-label="Budget Limit">
        <div className="budget-empty-row">
          <span>No {modeLabel.toLowerCase()} spending alarm set</span>
          <button type="button" className="mini-action-btn" onClick={openEditor}>
            + Set Limit
          </button>
        </div>
      </section>
    );
  }

  const barValue = Math.min(status.spentMinor, status.rule.limitMinor);

  return (
    <section
      className={`card budget-card-${status.level}`}
      aria-label="Budget Status"
    >
      <div className="budget-header">
        <div>
          <span className="budget-title">
            {modeLabel} Limit ({periodLabel(status.rule.period)})
          </span>
          <div className="budget-numbers">
            {formatMoney(status.spentMinor, 'KES')} / {formatMoney(status.rule.limitMinor, 'KES')}
          </div>
        </div>
        <button type="button" className="mini-action-btn" onClick={openEditor}>
          Change
        </button>
      </div>

      <progress
        className={`budget-progress budget-progress-${status.level}`}
        value={barValue}
        max={status.rule.limitMinor}
      />

      <p className={`budget-msg budget-msg-${status.level}`}>
        {status.level === 'alarm'
          ? status.overMinor > 0
            ? `OVER LIMIT by ${formatMoney(status.overMinor, 'KES')}!`
            : 'LIMIT REACHED (100%)!'
          : status.level === 'warn'
            ? `Careful! ${status.percent}% used — ${formatMoney(status.remainingMinor, 'KES')} left`
            : `${formatMoney(status.remainingMinor, 'KES')} left to spend`}
      </p>
    </section>
  );
}
