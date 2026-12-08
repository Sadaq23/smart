# Slice 2: Mode Separation, Simple Ledger & Running Balance

## Goal
Ask Business vs Personal at start, keep modes separate, and show a simple Excel-style ledger table with exact running balance.

## Data Touched
- Reads/writes `meta['active_bucket']` (`0` = Business, `1` = Personal).
- Reads `txs` via `by-time` index filtered by `b === bucket`.

## Error Codes
- `ERR_BUCKET_INVALID` — Mode must be `0` (Business) or `1` (Personal)
- `ERR_ENTRY_CATEGORY` — Category must match the selected Business or Personal mode
