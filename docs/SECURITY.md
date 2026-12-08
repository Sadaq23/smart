# Security Controls

1. **On-Device Privacy:** Zero servers, zero telemetry, zero trackers. All financial records stay in IndexedDB on the user's phone.
2. **Strict Production CSP:** `dist/index.html` blocks inline scripts, inline styles, `<object>`, and external network calls.
3. **Input Validation:** Every transaction passes `sanitizeTx()` and `toMinorUnits()` before storage.
4. **Local-Only Dev Server:** Vite binds strictly to `127.0.0.1` with `fs.strict: true`.
5. **Safe Dependencies:** Minimal package tree locked via `package-lock.json` and audited via `npm audit`.
