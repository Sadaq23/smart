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
