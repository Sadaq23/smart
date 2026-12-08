import { useState, type ChangeEvent } from 'react';
import { BigButton } from '../../core/ui/BigButton';
import {
  buildTextSummary,
  exportBackupBytes,
  restoreBackupBytes,
} from './backup.service';

interface BackupPanelProps {
  bucket: 0 | 1;
  onRestored: () => void;
}

export function BackupPanel({ bucket, onRestored }: BackupPanelProps) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleCopySummary() {
    setErrMsg('');
    setStatusMsg('');
    const text = await buildTextSummary(bucket);
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg('Summary copied! Paste it into WhatsApp or Messages.');
    } catch {
      alert(text);
    }
  }

  async function handleDownloadBackup() {
    setErrMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const bytes = await exportBackupBytes(pin);
      const blob = new Blob([new Uint8Array(bytes)], {
        type: 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const day = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `smart-ledger-${day}.slbak`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(
        `Backup saved (${(bytes.byteLength / 1024).toFixed(1)} KB). Keep this file safe!`
      );
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setErrMsg(
        code === 'ERR_BACKUP_PIN_SHORT'
          ? 'If using a PIN, enter at least 4 digits (or leave empty).'
          : 'Could not create backup file.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const count = await restoreBackupBytes(new Uint8Array(buf), pin);
      setStatusMsg(`Restored ${count} entries successfully!`);
      onRestored();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ERR_BACKUP_PIN_REQUIRED') {
        setErrMsg('This backup is locked. Enter its PIN above and pick the file again.');
      } else if (code === 'ERR_BACKUP_WRONG_PIN') {
        setErrMsg('Wrong PIN or damaged backup file.');
      } else {
        setErrMsg('Invalid backup file. Please choose a .slbak file.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <section className="card" aria-label="Backup and Share">
        <BigButton variant="neutral" onClick={() => setOpen(true)}>
          Backup, Restore &amp; Share Report
        </BigButton>
      </section>
    );
  }

  return (
    <section className="card" aria-label="Backup and Share Options">
      <div className="budget-header">
        <h2 className="section-title">Backup &amp; Share</h2>
        <button type="button" className="mini-action-btn" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>

      <BigButton variant="primary" onClick={handleCopySummary}>
        Copy Text Report (WhatsApp)
      </BigButton>

      <hr className="section-divider" />

      <label className="field-label" htmlFor="backup-pin">
        Optional Backup PIN (4+ digits)
      </label>
      <input
        id="backup-pin"
        className="big-input"
        type="password"
        inputMode="numeric"
        maxLength={16}
        placeholder="Leave empty for no PIN"
        value={pin}
        onChange={(e) => setPin(e.target.value)}
      />

      <div className="welcome-stack backup-actions">
        <BigButton variant="neutral" onClick={handleDownloadBackup} disabled={busy}>
          Save Compressed Backup File
        </BigButton>

        <label className="big-btn btn-neutral file-pick-btn">
          Restore From Backup File
          <input
            type="file"
            accept=".slbak"
            className="sr-only-input"
            onChange={handleFileSelected}
            disabled={busy}
          />
        </label>
      </div>

      {statusMsg && (
        <div className="undo-box" role="status">
          {statusMsg}
        </div>
      )}

      {errMsg && (
        <div className="error-box" role="alert">
          {errMsg}
        </div>
      )}
    </section>
  );
}
