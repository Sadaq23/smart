import { useCallback, useEffect, useState } from 'react';
import { ensurePersistence, getDb, getStorageEstimate } from './core/storage/db';
import { exportSupportCode, logEvent } from './core/logger/logger';
import { BigButton } from './core/ui/BigButton';
import { QuickEntry } from './features/01-quick-entry/QuickEntry';
import { LedgerView } from './features/02-ledger-view/LedgerView';
import { getActiveBucket, setActiveBucket } from './features/02-ledger-view/ledger.service';
import { BudgetPanel } from './features/03-budget-alarms/BudgetPanel';
import { AlarmModal } from './features/03-budget-alarms/AlarmModal';
import { evaluateBudget, type BudgetStatus } from './features/03-budget-alarms/budget.service';
import { playBudgetAlert } from './features/03-budget-alarms/alarmSound';
import { BackupPanel } from './features/04-backup-restore/BackupPanel';
import { MpesaImport } from './features/05-mpesa-import/MpesaImport';

export function App() {
  const [bucket, setBucket] = useState<0 | 1 | null>(null);
  const [loadingMode, setLoadingMode] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeAlarm, setActiveAlarm] = useState<BudgetStatus | null>(null);
  const [dbReady, setDbReady] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [usedKb, setUsedKb] = useState('0 KB');
  const [copied, setCopied] = useState(false);

  const refreshStorageStats = useCallback(async () => {
    const est = await getStorageEstimate();
    if (est) setUsedKb(`${(est.usedBytes / 1024).toFixed(1)} KB`);
  }, []);

  useEffect(() => {
    async function boot() {
      try {
        const db = await getDb();
        db.close();
        setDbReady(true);
        setBucket(await getActiveBucket());
        const isPersisted = await ensurePersistence();
        setPersisted(isPersisted);
        await refreshStorageStats();
        logEvent('INFO', 'APP_BOOT_OK', `persisted=${isPersisted}`);
      } catch {
        logEvent('ERR', 'APP_BOOT_FAIL');
      } finally {
        setLoadingMode(false);
      }
    }
    boot();
  }, [refreshStorageStats]);

  const handleChooseBucket = useCallback(async (chosen: 0 | 1) => {
    await setActiveBucket(chosen);
    setBucket(chosen);
    setActiveAlarm(null);
    logEvent('INFO', 'MODE_SET', `b=${chosen}`);
  }, []);

  const handleDataChanged = useCallback(
    async (savedKind?: 0 | 1) => {
      setRefreshTick((n) => n + 1);
      await refreshStorageStats();
      if (savedKind === 0 && bucket !== null) {
        const status = await evaluateBudget(bucket);
        if (status && status.level === 'alarm') {
          playBudgetAlert('alarm');
          setActiveAlarm(status);
          logEvent('WARN', 'SLICE3_ALARM_FIRED', `pct=${status.percent}`);
        } else if (status && status.level === 'warn') {
          playBudgetAlert('warn');
          logEvent('INFO', 'SLICE3_WARN_FIRED', `pct=${status.percent}`);
        }
      }
    },
    [bucket, refreshStorageStats]
  );

  const handleRestored = useCallback(async () => {
    const savedBucket = await getActiveBucket();
    if (savedBucket !== null) setBucket(savedBucket);
    setRefreshTick((n) => n + 1);
    await refreshStorageStats();
  }, [refreshStorageStats]);

  async function handleCopyHelp() {
    const code = exportSupportCode();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert(code);
    }
  }

  return (
    <main className="app-shell">
      <h1 className="page-title">Smart Ledger</h1>

      {loadingMode ? (
        <section className="card">Loading your ledger...</section>
      ) : bucket === null ? (
        <section className="card" aria-label="Choose Ledger Mode">
          <h2 className="section-title">What are you tracking right now?</h2>
          <p className="welcome-sub">
            Keep your shop money separate from home money. You can switch anytime.
          </p>
          <div className="welcome-stack">
            <BigButton variant="primary" onClick={() => handleChooseBucket(0)}>
              Business / Shop
            </BigButton>
            <BigButton variant="neutral" onClick={() => handleChooseBucket(1)}>
              Personal / Home
            </BigButton>
          </div>
        </section>
      ) : (
        <>
          <nav className="mode-switcher" aria-label="Business or Personal">
            <button
              type="button"
              className={`mode-btn ${bucket === 0 ? 'mode-btn-active' : ''}`}
              onClick={() => handleChooseBucket(0)}
            >
              Business / Shop
            </button>
            <button
              type="button"
              className={`mode-btn ${bucket === 1 ? 'mode-btn-active' : ''}`}
              onClick={() => handleChooseBucket(1)}
            >
              Personal / Home
            </button>
          </nav>

          <BudgetPanel
            bucket={bucket}
            refreshTick={refreshTick}
            onBudgetChanged={() => setRefreshTick((n) => n + 1)}
          />
          <MpesaImport bucket={bucket} onDataChanged={handleDataChanged} />
          <QuickEntry bucket={bucket} onDataChanged={handleDataChanged} />
          <LedgerView bucket={bucket} refreshTick={refreshTick} />
          <BackupPanel bucket={bucket} onRestored={handleRestored} />

          {activeAlarm && (
            <AlarmModal
              bucket={bucket}
              status={activeAlarm}
              onDismiss={() => setActiveAlarm(null)}
            />
          )}
        </>
      )}

      <section className="card">
        <div className="status-row">
          <span>Phone Storage</span>
          <span>{dbReady ? 'READY' : 'LOADING...'}</span>
        </div>
        <div className="status-row">
          <span>Data Protected</span>
          <span>{persisted ? 'YES' : 'STANDARD'}</span>
        </div>
        <div className="status-row">
          <span>Space Used</span>
          <span>{usedKb}</span>
        </div>
      </section>

      <BigButton variant="neutral" onClick={handleCopyHelp}>
        {copied ? 'Help Code Copied!' : 'Copy Help Code'}
      </BigButton>
    </main>
  );
}
