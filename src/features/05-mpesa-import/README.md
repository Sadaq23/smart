# Slice 5: M-Pesa SMS Parser & 1-Tap Importer

## Goal
Turn M-Pesa SMS confirmations into categorized ledger entries in 1 tap, including M-Pesa transaction fees and duplicate protection.

## Error Codes
- `ERR_MPESA_UNRECOGNIZED` — Text is not a valid M-Pesa confirmation SMS
- `ERR_MPESA_DUPLICATE` — Receipt code already exists in IndexedDB
