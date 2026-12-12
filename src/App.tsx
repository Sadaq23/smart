import { useCallback, useEffect, useState } from 'react';
import { t, type Lang } from './core/i18n/dict';
import { logEvent } from './core/logger/logger';
import { formatMoney } from './core/money/money';
import { getDb } from './core/storage/db';
import { BigButton } from './core/ui/BigButton';
import { ErrorBoundary } from './core/ui/ErrorBoundary';
import { QuickEntry } from './features/01-quick-entry/QuickEntry';
import { getActiveBucket, getLedgerSummary, setActiveBucket, type LedgerSummary } from './features/02-ledger-view/ledger.service';
import { LedgerView } from './features/02-ledger-view/LedgerView';
import { AlarmModal } from './features/03-budget-alarms/AlarmModal';
import { playBudgetAlert } from './features/03-budget-alarms/alarmSound';
import { evaluateBudget, type BudgetStatus } from './features/03-budget-alarms/budget.service';
import { BudgetPanel } from './features/03-budget-alarms/BudgetPanel';
import { MpesaImport } from './features/05-mpesa-import/MpesaImport';
import { SettingsPanel } from './features/06-settings/SettingsPanel';
import { DeniBook } from './features/07-deni-book/DeniBook';
import { StockPanel } from './features/08-lite-stock/StockPanel';
import { getStockOverview, sellStockItem, type StockOverview } from './features/08-lite-stock/stock.service';
import { mpesaPort } from './core/platform/mpesaPort';
import { getPendingMpesaItems, ingestMpesaItems, type PendingMpesaItem } from './features/09-auto-mpesa/autoMpesa.service';
import { DailyClosePanel } from './features/10-daily-close/DailyClosePanel';
import { MpesaQueueDrawer } from './features/09-auto-mpesa/MpesaQueueDrawer';

type Tab = 'home' | 'deni' | 'stock' | 'ledger';

export function App() {
  const [bucket, setBucket] = useState<0 | 1 | null>(null);
  const [loadingMode, setLoadingMode] = useState(true);
  const [tab, setTab] = useState<Tab>('home');
  const [showSettings, setShowSettings] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const [largeText, setLargeText] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeAlarm, setActiveAlarm] = useState<BudgetStatus | null>(null);
  const [todayStats, setTodayStats] = useState<LedgerSummary | null>(null);
  const [stockOv, setStockOv] = useState<StockOverview | null>(null);
  const [quickSellMsg, setQuickSellMsg] = useState('');
  const [pendingMpesa, setPendingMpesa] = useState<PendingMpesaItem[]>([]);
  const [showMpesaQueue, setShowMpesaQueue] = useState(false);

  useEffect(() => {
    async function boot() {
      try {
        const db = await getDb();
        const savedLang = await db.get('meta', 'lang');
        const savedLarge = await db.get('meta', 'large_text');
        db.close();
        if (savedLang === 'en' || savedLang === 'sw') setLang(savedLang);
        if (savedLarge === true) setLargeText(true);
        setBucket(await getActiveBucket());
        logEvent('INFO', 'V2_BOOT_OK');
      } catch {
        logEvent('ERR', 'V2_BOOT_FAIL');
      } finally {
        setLoadingMode(false);
      }
    }
    boot();
  }, []);

  const syncNativeMpesa = useCallback(async (activeBucket: 0 | 1) => {
    const nativeItems = await mpesaPort.drainQueue();
    if (nativeItems.length > 0) await ingestMpesaItems(nativeItems);
    const pending = await getPendingMpesaItems(activeBucket);
    setPendingMpesa(pending);
    if (pending.length > 0 && nativeItems.length > 0) setShowMpesaQueue(true);
  }, []);

  useEffect(() => {
    if (bucket === null) return;
    syncNativeMpesa(bucket).catch(() => {});
    const onVisible = () => {
      if (document.visibilityState === "visible") syncNativeMpesa(bucket).catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [bucket, refreshTick, syncNativeMpesa]);

  useEffect(() => {
    if (bucket === null) return;
    getLedgerSummary(bucket, 'today').then(setTodayStats).catch(() => {});
    if (bucket === 0) getStockOverview().then(setStockOv).catch(() => {});
  }, [bucket, refreshTick]);

  const handleChooseBucket = useCallback(async (chosen: 0 | 1) => {
    await setActiveBucket(chosen);
    setBucket(chosen);
    setTab('home');
    setShowSettings(false);
    setActiveAlarm(null);
  }, []);

  const handleDataChanged = useCallback(async (savedKind?: 0 | 1) => {
    setRefreshTick((n) => n + 1);
    if (savedKind === 0 && bucket !== null) {
      const status = await evaluateBudget(bucket);
      if (status?.level === 'alarm') {
        playBudgetAlert('alarm');
        setActiveAlarm(status);
      } else if (status?.level === 'warn') {
        playBudgetAlert('warn');
      }
    }
  }, [bucket]);

  async function handleQuickSellTap(itemId: number, itemName: string) {
    const res = await sellStockItem({ itemId, qtySold: 1, method: 0, idempotencyKey: `qs_${itemId}_${Date.now()}` });
    setQuickSellMsg(`Sold 1x ${itemName} (+${formatMoney(res.revenueMinor, 'KES')})`);
    setTimeout(() => setQuickSellMsg(''), 3000);
    handleDataChanged(1);
  }

  async function handleChangeLang(next: Lang) {
    setLang(next);
    const db = await getDb();
    await db.put('meta', next, 'lang');
    db.close();
  }

  async function handleToggleLarge() {
    const next = !largeText;
    setLargeText(next);
    const db = await getDb();
    await db.put('meta', next, 'large_text');
    db.close();
  }

  const hasStock = bucket === 0 && (stockOv?.items.length ?? 0) > 0;
  const heroValue = hasStock ? (stockOv?.todayTrueProfitMinor ?? 0) : (todayStats?.netBalance ?? 0);

  return (
    <main className={`app-shell ${largeText ? 'app-shell-large' : ''}`}>
      <header className="top-bar">
        <h1 className="top-title">{t('appName', lang)}</h1>
        {bucket !== null && (
          <button type="button" className="mini-action-btn" onClick={() => setShowSettings((s) => !s)}>
            ⚙ {t('settings', lang)}
          </button>
        )}
      </header>

      {loadingMode ? (
        <section className="card">Loading...</section>
      ) : bucket === null ? (
        <section className="card">
          <h2 className="section-title">What are you tracking right now?</h2>
          <p className="welcome-sub">Keep your shop money separate from home money.</p>
          <div className="welcome-stack">
            <BigButton variant="primary" onClick={() => handleChooseBucket(0)}>{t('shop', lang)}</BigButton>
            <BigButton variant="neutral" onClick={() => handleChooseBucket(1)}>{t('home', lang)}</BigButton>
          </div>
        </section>
      ) : showSettings ? (
        <ErrorBoundary name="Settings">
          <SettingsPanel
            bucket={bucket} lang={lang} largeText={largeText}
            onChangeLang={handleChangeLang} onToggleLargeText={handleToggleLarge}
            onRestored={() => setRefreshTick((n) => n + 1)} onClose={() => setShowSettings(false)}
          />
        </ErrorBoundary>
      ) : (
        <>
          <nav className="mode-switcher" aria-label="Business or Personal">
            <button type="button" className={`mode-btn ${bucket === 0 ? 'mode-btn-active' : ''}`} onClick={() => handleChooseBucket(0)}>{t('shop', lang)}</button>
            <button type="button" className={`mode-btn ${bucket === 1 ? 'mode-btn-active' : ''}`} onClick={() => handleChooseBucket(1)}>{t('home', lang)}</button>
          </nav>

          {tab === 'home' && (
            <ErrorBoundary name="Home">
              <section className="card">
                <div className="balance-hero">
                  <span className="balance-caption">{hasStock ? 'True Profit Today' : t('netToday', lang)}</span>
                  <span className={`balance-amount ${heroValue >= 0 ? 'text-in' : 'text-out'}`}>
                    {formatMoney(heroValue, 'KES')}
                  </span>
                  {bucket === 0 && (stockOv?.lowStockCount ?? 0) > 0 && (
                    <button type="button" className="deni-overdue-pill" onClick={() => setTab('stock')}>
                      ⚠ {stockOv?.lowStockCount} Low Stock Item(s)
                    </button>
                  )}
                </div>
                <div className="summary-grid split-top">
                  <div className="summary-box">
                    <span className="summary-label">{t('cashDrawer', lang)}</span>
                    <span className="summary-val">{formatMoney(todayStats?.cashBalance ?? 0, 'KES')}</span>
                  </div>
                  <div className="summary-box">
                    <span className="summary-label">{t('mpesaTotal', lang)}</span>
                    <span className="summary-val">{formatMoney(todayStats?.mpesaBalance ?? 0, 'KES')}</span>
                  </div>
                </div>
              </section>

              {pendingMpesa.length > 0 && (
                showMpesaQueue ? (
                  <MpesaQueueDrawer
                    items={pendingMpesa}
                    defaultBucket={bucket}
                    onConfirmed={(k) => handleDataChanged(k)}
                    onIgnored={() => setRefreshTick((n) => n + 1)}
                    onClose={() => setShowMpesaQueue(false)}
                  />
                ) : (
                  <section className="card budget-card-warn">
                    <BigButton variant="primary" onClick={() => setShowMpesaQueue(true)}>
                      🔔 {pendingMpesa.length} New M-Pesa Alert(s) — Review
                    </BigButton>
                  </section>
                )
              )}
              {hasStock && stockOv && (
                <section className="card" aria-label="Quick Sell">
                  <div className="budget-header">
                    <span className="budget-title">1-Tap Cash Sale</span>
                    <button type="button" className="mini-action-btn" onClick={() => setTab('stock')}>All Items</button>
                  </div>
                  {quickSellMsg && <div className="undo-box" role="status">{quickSellMsg}</div>}
                  <div className="cat-grid">
                    {stockOv.items.slice(0, 4).map((item) => (
                      <button key={item.id} type="button" className="cat-btn" onClick={() => handleQuickSellTap(item.id, item.name)}>
                        {item.name} · {formatMoney(item.sell, 'KES')}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <BudgetPanel bucket={bucket} refreshTick={refreshTick} onBudgetChanged={() => setRefreshTick((n) => n + 1)} />
              <QuickEntry bucket={bucket} lang={lang} onDataChanged={handleDataChanged} />
              <MpesaImport bucket={bucket} onDataChanged={handleDataChanged} />
            </ErrorBoundary>
          )}

          {tab === 'deni' && bucket === 0 && (
            <ErrorBoundary name="Deni">
              <DeniBook bucket={bucket} lang={lang} refreshTick={refreshTick} onDataChanged={() => setRefreshTick((n) => n + 1)} />
            </ErrorBoundary>
          )}

          {tab === 'stock' && bucket === 0 && (
            <ErrorBoundary name="Stock">
              <StockPanel refreshTick={refreshTick} onDataChanged={() => setRefreshTick((n) => n + 1)} />
            </ErrorBoundary>
          )}

          {tab === 'ledger' && (
            <ErrorBoundary name="Ledger">
              <DailyClosePanel bucket={bucket} refreshTick={refreshTick} />
              <LedgerView bucket={bucket} refreshTick={refreshTick} onDataChanged={() => setRefreshTick((n) => n + 1)} />
            </ErrorBoundary>
          )}

          {activeAlarm && (
            <AlarmModal bucket={bucket} status={activeAlarm} onDismiss={() => setActiveAlarm(null)} />
          )}

          <nav className={`bottom-nav ${bucket === 0 ? 'bottom-nav-4' : 'bottom-nav-2'}`} aria-label="Main Tabs">
            <button type="button" className={`bnav-btn ${tab === 'home' ? 'bnav-active' : ''}`} onClick={() => setTab('home')}>{t('tabHome', lang)}</button>
            {bucket === 0 && (
              <>
                <button type="button" className={`bnav-btn ${tab === 'deni' ? 'bnav-active' : ''}`} onClick={() => setTab('deni')}>{t('tabDeni', lang)}</button>
                <button type="button" className={`bnav-btn ${tab === 'stock' ? 'bnav-active' : ''}`} onClick={() => setTab('stock')}>{t('tabStock', lang)}</button>
              </>
            )}
            <button type="button" className={`bnav-btn ${tab === 'ledger' ? 'bnav-active' : ''}`} onClick={() => setTab('ledger')}>{t('tabLedger', lang)}</button>
          </nav>
        </>
      )}
    </main>
  );
}
