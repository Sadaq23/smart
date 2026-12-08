import { formatMoney } from '../../core/money/money';
import { BigButton } from '../../core/ui/BigButton';
import type { BudgetStatus } from './budget.service';

interface AlarmModalProps {
  bucket: 0 | 1;
  status: BudgetStatus;
  onDismiss: () => void;
}

export function AlarmModal({ bucket, status, onDismiss }: AlarmModalProps) {
  const modeLabel = bucket === 0 ? 'Business' : 'Personal';

  return (
    <div className="alarm-overlay" role="alertdialog" aria-modal="true" aria-labelledby="alarm-heading">
      <div className="alarm-modal">
        <h2 id="alarm-heading" className="alarm-heading">
          SPENDING ALARM!
        </h2>
        <p className="alarm-body">
          Your <strong>{modeLabel}</strong> spending has reached{' '}
          <strong>{status.percent}%</strong> of your limit.
        </p>
        <div className="alarm-figures">
          <div>Spent: {formatMoney(status.spentMinor, 'KES')}</div>
          <div>Limit: {formatMoney(status.rule.limitMinor, 'KES')}</div>
          {status.overMinor > 0 && (
            <div className="alarm-over">
              Over by: {formatMoney(status.overMinor, 'KES')}
            </div>
          )}
        </div>
        <BigButton variant="out" onClick={onDismiss}>
          I Understand — Close Alarm
        </BigButton>
      </div>
    </div>
  );
}
