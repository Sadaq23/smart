# Project Error & Prevention Log

Keep every build/security issue logged here so it never repeats.

## 1. `npm audit` High Severity in `tar <= 8.0.1`
- **Where:** Dev tool `@capacitor/cli` (`tar@7.5.24`)
- **Cause:** Transitive dev dependency pinned to vulnerable `tar` 7.x. (App runtime had 0 issues.)
- **Fix:** Override `tar` to `>=8.0.2` via `npm pkg set overrides.tar=">=8.0.2"`.
- **Rule:** Always check `npm audit --omit=dev` (app code) and `npm audit` (dev tools) after adding packages.

## 2. `TS2882` on `import './core/ui/elder.css'`
- **Where:** `src/main.tsx`
- **Cause:** TypeScript 7 enables `noUncheckedSideEffectImports` and `"types": []` by default, so `.css` imports have no type definition.
- **Fix:** Add `"types": ["vite/client"]` in `tsconfig.json`.
- **Rule:** Always include `"types": ["vite/client"]` in Vite + TS 7 configs.

## 3. `TS2345` on `pipeThrough(new CompressionStream('gzip'))`
- **Where:** `src/core/storage/compress.ts`
- **Cause:** `CompressionStream` expects `BufferSource` (`ArrayBuffer`-backed), which clashes with `ReadableStream<Uint8Array<ArrayBufferLike>>` in strict DOM types.
- **Fix:** Consume `cs.readable` with `new Response(cs.readable).arrayBuffer()` and write `new Uint8Array(data)` via `cs.writable.getWriter()`.
- **Rule:** Wrap typed arrays with `new Uint8Array(x)` when passing to Web Stream APIs requiring `BufferSource`.
