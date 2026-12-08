# Practical Android M-Pesa Integration Roadmap

## Why NOT `READ_SMS` First
Google Play heavily restricts `READ_SMS` and rejects most apps without bank/regulator verification.

## Recommended Path (Zero Battery + Play Store Friendly)
1. **PWA Share Target (Active Now):** Users tap Share on an M-Pesa SMS -> Smart Ledger.
2. **Android Notification Listener (Next Native Step):** When wrapping with Capacitor (`npx cap add android`), add a tiny `NotificationListenerService` in Kotlin that wakes up *only* when an `M-PESA` notification arrives and passes the text straight into `parseMpesaSms()`.
