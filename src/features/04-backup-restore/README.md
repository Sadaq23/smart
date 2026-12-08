# Slice 4: Compressed Encrypted Backup, Restore & Share

## Goal
Protect users against phone loss with tiny Gzip-compressed `.slbak` files (optionally PIN-locked with AES-256-GCM) plus 1-tap WhatsApp text reports.

## File Format (`SLBK`)
- Bytes `0..3`: Magic header `SLBK`
- Byte `4`: `0x00` (Gzip plain) or `0x01` (16B salt + 12B IV + AES-GCM ciphertext)

## Error Codes
- `ERR_BACKUP_PIN_SHORT` — PIN must be 4+ characters if used
- `ERR_BACKUP_PIN_REQUIRED` — Encrypted file needs a PIN
- `ERR_BACKUP_WRONG_PIN` — Wrong PIN or tampered file
- `ERR_BACKUP_INVALID_FILE` / `ERR_BACKUP_CORRUPT` — Invalid file rejected before touching DB
