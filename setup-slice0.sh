#!/usr/bin/env bash
set -euo pipefail

# Verify we are inside smart-ledger and Node >= 22.12 is present
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
NODE_MINOR=$(node -p "process.versions.node.split('.')[1]")
if [ "$NODE_MAJOR" -lt 22 ] || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -lt 12 ]; }; then
  echo "ERROR: Node.js >= 22.12.0 is required. Found: $(node -v)"
  exit 1
fi

echo ">>> Creating Slice 0 folder structure..."
mkdir -p public docs \
  src/core/money \
  src/core/storage \
  src/core/logger \
  src/core/ui \
  src/features

# ------------------------------------------------------------------------------
# 1. Hygiene & Security Configs
# ------------------------------------------------------------------------------
cat << 'INNER' > .gitignore
node_modules/
dist/
android/
ios/
.env
.env.*
*.bak
*.log
INNER

cat << 'INNER' > .npmrc
save-exact=true
fund=false
audit=true
INNER

cat << 'INNER' > package.json
{
  "name": "smart-ledger",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host 127.0.0.1",
    "test": "vitest run",
    "test:watch": "vitest",
    "audit:check": "npm audit --audit-level=moderate",
    "cap:sync": "npm run build && npx cap sync android"
  },
  "dependencies": {
    "@capacitor/core": "^8.6.2",
    "idb": "^8.0.4",
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  },
  "devDependencies": {
    "@capacitor/cli": "^8.6.2",
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.1",
    "fake-indexeddb": "^6.2.8",
    "typescript": "^7.0.2",
    "vite": "^8.4.2",
    "vitest": "^5.1.2"
  }
}
INNER

cat << 'INNER' > tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "rootDir": "src",
    "types": [],
    "skipLibCheck": true,
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true
  },
  "include": ["src"]
}
INNER

cat << 'INNER' > vite.config.ts
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function strictProdCsp(): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');

  return {
    name: 'strict-prod-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<head>',
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), strictProdCsp()],
  server: {
    host: '127.0.0.1',
    strictPort: true,
    fs: {
      strict: true,
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
INNER

cat << 'INNER' > vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
INNER

cat << 'INNER' > capacitor.config.ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.smartledger.app',
  appName: 'Smart Ledger',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [],
  },
};

export default config;
INNER

cat << 'INNER' > public/manifest.webmanifest
{
  "name": "Smart Ledger",
  "short_name": "Ledger",
  "description": "Simple offline business & home budget ledger",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#111827",
  "icons": []
}
INNER

cat << 'INNER' > index.html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#111827" />
    <meta name="referrer" content="no-referrer" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <title>Smart Ledger</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
INNER

# ------------------------------------------------------------------------------
# 2. Core: Integer Money Math
# ------------------------------------------------------------------------------
cat << 'INNER' > src/core/money/money.ts
export function toMinorUnits(input: string | number): number {
  const cleaned = String(input).replace(/,/g, '').trim();
  if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('ERR_MONEY_INVALID');
  }

  const isNeg = cleaned.startsWith('-');
  const unsigned = isNeg ? cleaned.slice(1) : cleaned;
  const [whole, frac = ''] = unsigned.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));

  if (!Number.isSafeInteger(minor)) {
    throw new Error('ERR_MONEY_OVERFLOW');
  }
  return isNeg ? -minor : minor;
}

export function fromMinorUnits(minor: number): number {
  return minor / 100;
}

export function addMoney(a: number, b: number): number {
  const sum = a + b;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(sum)) {
    throw new Error('ERR_MONEY_OVERFLOW');
  }
  return sum;
}

export function subtractMoney(a: number, b: number): number {
  const diff = a - b;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(diff)) {
    throw new Error('ERR_MONEY_OVERFLOW');
  }
  return diff;
}

export function formatMoney(minor: number, currency = 'KES'): string {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'KES';
  const sign = minor < 0 ? '-' : '';
  const absMajor = Math.abs(minor) / 100;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(absMajor);
  return `${sign}${safeCurrency} ${formatted}`;
}
INNER

cat << 'INNER' > src/core/money/money.test.ts
import { describe, it, expect } from 'vitest';
import { toMinorUnits, addMoney, subtractMoney, formatMoney } from './money';

describe('money core', () => {
  it('converts decimal strings safely without float drift', () => {
    expect(toMinorUnits('19.99')).toBe(1999);
    expect(toMinorUnits('1,250.5')).toBe(125050);
    expect(toMinorUnits('500')).toBe(50000);
    expect(toMinorUnits('-12.34')).toBe(-1234);
  });

  it('rejects invalid or oversized amounts', () => {
    expect(() => toMinorUnits('abc')).toThrow('ERR_MONEY_INVALID');
    expect(() => toMinorUnits('10.999')).toThrow('ERR_MONEY_INVALID');
    expect(() => toMinorUnits('9999999999999')).toThrow('ERR_MONEY_INVALID');
  });

  it('adds and subtracts exact integers', () => {
    const a = toMinorUnits('0.10');
    const b = toMinorUnits('0.20');
    expect(addMoney(a, b)).toBe(30);
    expect(subtractMoney(b, a)).toBe(10);
  });

  it('formats cleanly for elders', () => {
    expect(formatMoney(50000, 'KES')).toBe('KES 500');
    expect(formatMoney(125050, 'KES')).toBe('KES 1,250.50');
    expect(formatMoney(-25000, 'KES')).toBe('-KES 250');
  });
});
INNER

# ------------------------------------------------------------------------------
# 3. Core: Gzip Compression
# ------------------------------------------------------------------------------
cat << 'INNER' > src/core/storage/compress.ts
export async function compressText(text: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  }).pipeThrough(new CompressionStream('gzip'));

  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function decompressText(data: Uint8Array): Promise<string> {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data);
      controller.close();
    },
  }).pipeThrough(new DecompressionStream('gzip'));

  const buffer = await new Response(stream).arrayBuffer();
  return new TextDecoder().decode(buffer);
}
INNER

cat << 'INNER' > src/core/storage/compress.test.ts
import { describe, it, expect } from 'vitest';
import { compressText, decompressText } from './compress';

describe('gzip compression core', () => {
  it('compresses and restores ledger data accurately', async () => {
    const sample = JSON.stringify(
      Array.from({ length: 100 }, (_, i) => [1733688000 + i, 0, 1, 50000, 0, 'stock'])
    );
    const compressed = await compressText(sample);
    const restored = await decompressText(compressed);

    expect(restored).toBe(sample);
    expect(compressed.byteLength).toBeLessThan(sample.length / 3);
  });
});
INNER

# ------------------------------------------------------------------------------
# 4. Core: Local IndexedDB Storage (With Input Bounds Validation)
# ------------------------------------------------------------------------------
cat << 'INNER' > src/core/storage/db.ts
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface CompactTx {
  id?: number;
  t: number;
  k: 0 | 1;
  c: number;
  a: number;
  b: 0 | 1;
  n?: string;
}

export interface LedgerDB extends DBSchema {
  txs: {
    key: number;
    value: CompactTx;
    indexes: { 'by-time': number };
  };
  meta: {
    key: string;
    value: unknown;
  };
}

export function sanitizeTx(tx: CompactTx): CompactTx {
  if (!Number.isSafeInteger(tx.t) || tx.t <= 0) throw new Error('ERR_TX_TIME');
  if (tx.k !== 0 && tx.k !== 1) throw new Error('ERR_TX_KIND');
  if (!Number.isSafeInteger(tx.c) || tx.c < 0 || tx.c > 999) throw new Error('ERR_TX_CAT');
  if (!Number.isSafeInteger(tx.a) || tx.a <= 0) throw new Error('ERR_TX_AMOUNT');
  if (tx.b !== 0 && tx.b !== 1) throw new Error('ERR_TX_BUCKET');

  const note = tx.n ? tx.n.trim().slice(0, 120) : undefined;
  return { ...tx, n: note };
}

export async function getDb(dbName = 'smart-ledger-v1'): Promise<IDBPDatabase<LedgerDB>> {
  return openDB<LedgerDB>(dbName, 1, {
    upgrade(db) {
      const txStore = db.createObjectStore('txs', {
        keyPath: 'id',
        autoIncrement: true,
      });
      txStore.createIndex('by-time', 't');
      db.createObjectStore('meta');
    },
  });
}

export async function ensurePersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export async function getStorageEstimate(): Promise<{
  usedBytes: number;
  quotaBytes: number;
} | null> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}
INNER

cat << 'INNER' > src/core/storage/db.test.ts
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { getDb, sanitizeTx, type CompactTx } from './db';

describe('indexeddb storage core', () => {
  it('validates, stores, and retrieves compact transactions', async () => {
    const db = await getDb('test-db-' + Math.random());

    const row: CompactTx = sanitizeTx({
      t: 1733688000,
      k: 0,
      c: 2,
      a: 45000,
      b: 0,
      n: '  sugar  ',
    });

    const id = await db.add('txs', row);
    const saved = await db.get('txs', id);
    expect(saved?.a).toBe(45000);
    expect(saved?.n).toBe('sugar');

    await db.put('meta', 'KES', 'currency');
    expect(await db.get('meta', 'currency')).toBe('KES');

    db.close();
  });

  it('rejects malformed or negative transaction records', () => {
    expect(() =>
      sanitizeTx({ t: 1733688000, k: 0, c: 1, a: -100, b: 0 })
    ).toThrow('ERR_TX_AMOUNT');
  });
});
INNER

# ------------------------------------------------------------------------------
# 5. Core: Privacy-Safe Diagnostic Logger
# ------------------------------------------------------------------------------
cat << 'INNER' > src/core/logger/logger.ts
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
INNER

cat << 'INNER' > src/core/logger/logger.test.ts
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
INNER

# ------------------------------------------------------------------------------
# 6. Core: Elder-Friendly UI Kit (Zero Inline Styles for Strict CSP)
# ------------------------------------------------------------------------------
cat << 'INNER' > src/core/ui/elder.css
:root {
  --bg: #f9fafb;
  --surface: #ffffff;
  --text: #111827;
  --border: #d1d5db;
  --primary: #1d4ed8;
  --in: #15803d;
  --out: #b91c1c;
  --radius: 14px;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 18px;
  line-height: 1.45;
  background: var(--bg);
  color: var(--text);
}

.app-shell {
  max-width: 540px;
  margin: 0 auto;
  padding: 20px 16px 40px;
}

.page-title {
  font-size: 28px;
  margin: 0 0 14px;
}

.card {
  background: var(--surface);
  border: 2px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
  margin-bottom: 16px;
}

.big-btn {
  width: 100%;
  min-height: 56px;
  padding: 14px 18px;
  font-size: 20px;
  font-weight: 700;
  border-radius: var(--radius);
  border: 2px solid transparent;
  cursor: pointer;
}

.big-btn:focus-visible {
  outline: 4px solid #f59e0b;
  outline-offset: 2px;
}

.btn-primary { background: var(--primary); color: #ffffff; }
.btn-in { background: var(--in); color: #ffffff; }
.btn-out { background: var(--out); color: #ffffff; }
.btn-neutral { background: #ffffff; color: var(--text); border-color: var(--text); }

.status-row {
  display: flex;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid #e5e7eb;
  font-weight: 600;
}

.status-row:last-child {
  border-bottom: none;
}
INNER

cat << 'INNER' > src/core/ui/BigButton.tsx
import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'in' | 'out' | 'neutral';

interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function BigButton({ variant = 'primary', className = '', ...props }: BigButtonProps) {
  return (
    <button
      className={`big-btn btn-${variant} ${className}`.trim()}
      {...props}
    />
  );
}
INNER

# ------------------------------------------------------------------------------
# 7. App Entry Shell
# ------------------------------------------------------------------------------
cat << 'INNER' > src/App.tsx
import { useEffect, useState } from 'react';
import { ensurePersistence, getDb, getStorageEstimate } from './core/storage/db';
import { exportSupportCode, logEvent } from './core/logger/logger';
import { formatMoney } from './core/money/money';
import { BigButton } from './core/ui/BigButton';

export function App() {
  const [dbReady, setDbReady] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [usedKb, setUsedKb] = useState<string>('0 KB');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function boot() {
      try {
        const db = await getDb();
        db.close();
        setDbReady(true);
        const isPersisted = await ensurePersistence();
        setPersisted(isPersisted);
        const est = await getStorageEstimate();
        if (est) {
          setUsedKb(`${(est.usedBytes / 1024).toFixed(1)} KB`);
        }
        logEvent('INFO', 'SLICE0_BOOT_OK', `persisted=${isPersisted}`);
      } catch {
        logEvent('ERR', 'SLICE0_BOOT_FAIL');
      }
    }
    boot();
  }, []);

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

      <section className="card">
        <div className="status-row">
          <span>Sample Balance</span>
          <span>{formatMoney(125000, 'KES')}</span>
        </div>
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
INNER

cat << 'INNER' > src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './core/ui/elder.css';
import { App } from './App';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('ERR_ROOT_MISSING');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
INNER

# ------------------------------------------------------------------------------
# 8. Simple Short Documentation
# ------------------------------------------------------------------------------
cat << 'INNER' > src/core/README.md
# Core Modules Guide

| Folder | What It Does | Key File |
| :--- | :--- | :--- |
| `money/` | Exact integer currency math (prevents decimal bugs) | `money.ts` |
| `storage/` | Local IndexedDB database, record validator, Gzip compressor | `db.ts`, `compress.ts` |
| `logger/` | Privacy-safe ring buffer (max 100 event codes, no amounts) | `logger.ts` |
| `ui/` | High-contrast Elder UI styles & `56px` buttons | `elder.css`, `BigButton.tsx` |
INNER

cat << 'INNER' > docs/SLICE_0_FOUNDATION.md
# Slice 0: Foundation & Security Baseline

## Goal
Offline-first PWA + Capacitor Android shell, integer money math, compressed local storage, and elder-friendly UI.

## Commands
- `npm run dev` — Local dev server (`127.0.0.1` only)
- `npm run test` — Run unit tests
- `npm run build` — Typecheck + build `dist/`
- `npm run audit:check` — Verify zero moderate/high CVEs

## Error Codes
- `ERR_MONEY_INVALID` — Invalid amount format
- `ERR_MONEY_OVERFLOW` — Amount too large for safe integer math
- `ERR_TX_AMOUNT` / `ERR_TX_TIME` — Invalid transaction record rejected
- `SLICE0_BOOT_FAIL` — IndexedDB failed to open
INNER

cat << 'INNER' > docs/SECURITY.md
# Security Controls

1. **On-Device Privacy:** Zero servers, zero telemetry, zero trackers. All financial records stay in IndexedDB on the user's phone.
2. **Strict Production CSP:** `dist/index.html` blocks inline scripts, inline styles, `<object>`, and external network calls.
3. **Input Validation:** Every transaction passes `sanitizeTx()` and `toMinorUnits()` before storage.
4. **Local-Only Dev Server:** Vite binds strictly to `127.0.0.1` with `fs.strict: true`.
5. **Safe Dependencies:** Minimal package tree locked via `package-lock.json` and audited via `npm audit`.
INNER

# ------------------------------------------------------------------------------
# 9. Install, Security Audit, Unit Tests & Production Build
# ------------------------------------------------------------------------------
echo ">>> Installing dependencies..."
npm install

echo ">>> Running security audit..."
npm run audit:check

echo ">>> Running Slice 0 unit tests..."
npm run test

echo ">>> Running strict TypeScript + Production build..."
npm run build

echo ""
echo "✅ SLICE 0 COMPLETE & VERIFIED!"
echo "Run 'npm run dev' to preview locally on http://127.0.0.1:5173"
