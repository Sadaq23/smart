# Slice 1: Quick Entry

## Goal
Record Money In (`k=1`) or Money Out (`k=0`) in 3 taps with instant Undo.

## Data Touched
- Reads/writes `txs` store in IndexedDB (`smart-ledger-v1`).
- Categories stored as compact numeric IDs (`categories.ts`).

## Error Codes
- `ERR_MONEY_INVALID` / `ERR_ENTRY_POSITIVE_ONLY` — Amount must be a valid number > 0
- `ERR_ENTRY_CATEGORY` — Category does not match In/Out type
- `ERR_ENTRY_ID` — Invalid ID passed to Undo
