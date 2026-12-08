# Slice 3: Budget Limits & Alarm System

## Goal
Let users set a simple spending limit (`Daily`, `7 Days`, or `This Month`) per mode and receive a clear warning at 80% and a full alarm (modal + sound + vibration) at 100%+.

## Data Touched
- Reads/writes `meta['budget_0']` (Business) and `meta['budget_1']` (Personal).
- Sums `txs` where `b === bucket && k === 0` inside the selected period.

## Error Codes
- `ERR_BUDGET_POSITIVE_ONLY` — Limit must be > 0
- `SLICE3_AUDIO_BLOCKED` — Device muted or browser blocked Web Audio
