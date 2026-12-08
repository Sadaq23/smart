export type LogLevel = 'INFO' | 'WARN' | 'ERR';

const MAX_LOGS = 100;
const STORAGE_KEY = 'smart_ledger_diag_v1';
let memoryLogs: string[] = [];

function nowStamp(): string {
  return new Date().toISOString().slice(11, 19);
}

function safeToken(raw: string, maxLen: number): string {
  return raw.replace(/[^a-zA-Z0-9_=.,:-]/g, '').slice(0, maxLen);
}

export function logEvent(level: LogLevel, code: string, detail?: string): void {
  const cleanCode = safeToken(code, 32) || 'UNKNOWN_EVT';
  const cleanDetail = detail ? safeToken(detail, 60) : '';
  const line = `[${nowStamp()}] [${level}] ${cleanCode}${cleanDetail ? ` (${cleanDetail})` : ''}`;

  memoryLogs.push(line);
  if (memoryLogs.length > MAX_LOGS) {
    memoryLogs = memoryLogs.slice(-MAX_LOGS);
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryLogs));
    }
  } catch {
    // Ignore storage quota errors in logger
  }
}

export function getLogs(): string[] {
  if (memoryLogs.length === 0 && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          memoryLogs = parsed.filter((x): x is string => typeof x === 'string').slice(-MAX_LOGS);
        }
      }
    } catch {
      memoryLogs = [];
    }
  }
  return [...memoryLogs];
}

export function exportSupportCode(): string {
  const recent = getLogs().slice(-25).join('\n');
  return `APP: SmartLedger v0.1.0\nLOGS:\n${recent || 'NO_EVENTS'}`;
}

export function clearLogs(): void {
  memoryLogs = [];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}
