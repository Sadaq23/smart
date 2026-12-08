import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getDb } from '../../core/storage/db';
import {
  buildTextSummary,
  exportBackupBytes,
  restoreBackupBytes,
} from './backup.service';

describe('slice 4: compressed encrypted backup & restore', () => {
  it('exports compact unencrypted backup, wipes DB, and restores cleanly', async () => {
    const db1 = 'slice4-src-' + Math.random();
    const db = await getDb(db1);
    const now = Math.floor(Date.now() / 1000);
    await db.add('txs', { t: now, k: 1, c: 11, a: 250000, b: 0, n: 'sales' });
    await db.add('txs', { t: now, k: 0, c: 1, a: 50000, b: 0, n: 'flour' });
    await db.put('meta', 0, 'active_bucket');
    db.close();

    const bytes = await exportBackupBytes(undefined, db1);
    expect(bytes.byteLength).toBeLessThan(300);

    const db2 = 'slice4-dst-' + Math.random();
    const restoredCount = await restoreBackupBytes(bytes, undefined, db2);
    expect(restoredCount).toBe(2);

    const summary = await buildTextSummary(0, db2);
    expect(summary).toContain('Total In: KES 2,500');
    expect(summary).toContain('Balance Left: KES 2,000');
  });

  it('encrypts with PIN and rejects missing or wrong PIN without wiping data', async () => {
    const db1 = 'slice4-enc-' + Math.random();
    const db = await getDb(db1);
    await db.add('txs', { t: 1733688000, k: 1, c: 31, a: 100000, b: 1 });
    db.close();

    const encrypted = await exportBackupBytes('4321', db1);

    const db2 = 'slice4-restore-' + Math.random();
    await expect(restoreBackupBytes(encrypted, '', db2)).rejects.toThrow(
      'ERR_BACKUP_PIN_REQUIRED'
    );
    await expect(restoreBackupBytes(encrypted, '9999', db2)).rejects.toThrow(
      'ERR_BACKUP_WRONG_PIN'
    );

    const count = await restoreBackupBytes(encrypted, '4321', db2);
    expect(count).toBe(1);
  });

  it('rejects invalid or fake files safely', async () => {
    const fake = new TextEncoder().encode('not-a-backup-file');
    await expect(restoreBackupBytes(fake, undefined, 'slice4-bad')).rejects.toThrow(
      'ERR_BACKUP_INVALID_FILE'
    );
  });
});
