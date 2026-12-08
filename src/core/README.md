# Core Modules Guide

| Folder | What It Does | Key File |
| :--- | :--- | :--- |
| `money/` | Exact integer currency math (prevents decimal bugs) | `money.ts` |
| `storage/` | Local IndexedDB database, record validator, Gzip compressor | `db.ts`, `compress.ts` |
| `logger/` | Privacy-safe ring buffer (max 100 event codes, no amounts) | `logger.ts` |
| `ui/` | High-contrast Elder UI styles & `56px` buttons | `elder.css`, `BigButton.tsx` |
