import { describe, it, expect, beforeEach } from 'vitest';
import { logEvent, getLogs, exportSupportCode, clearLogs } from './logger';

describe('privacy-safe logger', () => {
  beforeEach(() => clearLogs());

  it('caps logs at 100 entries, strips unsafe chars, and exports code', () => {
    for (let i = 0; i < 120; i++) {
      logEvent('INFO', `EVT_${i}`, '<script>ok</script>');
    }
    const logs = getLogs();
    expect(logs.length).toBe(100);
    expect(logs[0]).toContain('EVT_20');
    expect(logs[99]).not.toContain('<');
    expect(exportSupportCode()).toContain('EVT_119');
  });
});
