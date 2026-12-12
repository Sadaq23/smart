import { useEffect, useState } from 'react';
import { t, type Lang } from '../../core/i18n/dict';
import { exportSupportCode } from '../../core/logger/logger';
import { formatMoney } from '../../core/money/money';
import { ensurePersistence, getStorageEstimate } from '../../core/storage/db';
import { BigButton } from '../../core/ui/BigButton';
import { getCategoryLabel } from '../01-quick-entry/categories';
import { getTrashEntries, restoreDeletedEntry, type SavedEntry } from '../01-quick-entry/entry.service';
import { mpesaPort } from '../../core/platform/mpesaPort';
import { BackupPanel } from '../04-backup-restore/BackupPanel';

interface SettingsPanelProps {
  bucket: 0 | 1;
  lang: Lang;
  largeText: boolean;
  onChangeLang: (l: Lang) => void;
  onToggleLargeText: () => void;
  onRestored: () => void;
  onClose: () => void;
}

export function SettingsPanel({
  bucket, lang, largeText, onChangeLang, onToggleLargeText, onRestored, onClose,
}: SettingsPanelProps) {
  const [trash, setTrash] = useState<SavedEntry[]>([]);
  const [persisted, setPersisted] = useState(false);
  const [usedKb, setUsedKb] = useState('0 KB');
  const [copied, setCopied] = useState(false);
  const [mpesaOn, setMpesaOn] = useState(false);
  const isAndroid = mpesaPort.isNativeAndroid();

  useEffect(() => {
    getTrashEntries(bucket).then(setTrash).catch(() => setTrash([]));
    ensurePersistence().then(setPersisted).catch(() => {});
    if (mpesaPort.isNativeAndroid()) mpesaPort.isEnabled().then(setMpesaOn).catch(() => {});
    getStorageEstimate().then((e) => {
      if (e) setUsedKb(`${(e.usedBytes / 1024).toFixed(1)} KB`);
    }).catch(() => {});
  }, [bucket]);

  async function handleRestoreTrash(id: number) {
    await restoreDeletedEntry(id);
    setTrash(await getTrashEntries(bucket));
    onRestored();
  }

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
    <div>
      <section className="card">
        <div className="budget-header">
          <h2 className="section-title">{t('settings', lang)}</h2>
          <button type="button" className="mini-action-btn" onClick={onClose}>
            {t('back', lang)}
          </button>
        </div>

        <p className="field-label">Language / Lugha</p>
        <div className="two-col-grid">
          <button
            type="button"
            className={`filter-btn ${lang === 'en' ? 'filter-btn-active' : ''}`}
            onClick={() => onChangeLang('en')}
          >
            English
          </button>
          <button
            type="button"
            className={`filter-btn ${lang === 'sw' ? 'filter-btn-active' : ''}`}
            onClick={() => onChangeLang('sw')}
          >
            Kiswahili
          </button>
        </div>

        <label className="fee-check-row">
          <input type="checkbox" checked={largeText} onChange={onToggleLargeText} />
          <span>Large Text Mode (Easier Reading)</span>
        </label>
      </section>

      <section className="card">
        <h3 className="section-title">{t('trashTitle', lang)}</h3>
        {trash.length === 0 ? (
          <p className="empty-ledger">Trash is empty.</p>
        ) : (
          trash.map((item) => (
            <div key={item.id} className="status-row">
              <span>
                {getCategoryLabel(item.c)} ({formatMoney(item.a, 'KES')})
              </span>
              <button
                type="button"
                className="mini-action-btn"
                onClick={() => handleRestoreTrash(item.id)}
              >
                {t('restore', lang)}
              </button>
            </div>
          ))
        )}
      </section>

      {isAndroid && (
        <section className="card">
          <h3 className="section-title">Auto M-Pesa Capture</h3>
          <div className="status-row"><span>Status</span><span>{mpesaOn ? "ACTIVE ✓" : "OFF"}</span></div>
          <div className="welcome-stack backup-actions">
            <BigButton variant="primary" onClick={() => mpesaPort.openNotificationAccess()}>
              {mpesaOn ? "Check M-Pesa Access" : "Enable Auto M-Pesa Capture"}
            </BigButton>
            <BigButton variant="neutral" onClick={() => mpesaPort.openBatterySettings()}>
              Fix Battery Saver (Tecno / Infinix)
            </BigButton>
          </div>
        </section>
      )}
      <BackupPanel bucket={bucket} onRestored={onRestored} />

      <section className="card">
        <h3 className="section-title">About &amp; Help</h3>
        <div className="status-row"><span>Data Protected</span><span>{persisted ? 'YES' : 'STANDARD'}</span></div>
        <div className="status-row"><span>Space Used</span><span>{usedKb}</span></div>
        <div className="backup-actions">
          <BigButton variant="neutral" onClick={handleCopyHelp}>
            {copied ? 'Help Code Copied!' : 'Copy Support Diagnostics'}
          </BigButton>
        </div>
      </section>
    </div>
  );
}
