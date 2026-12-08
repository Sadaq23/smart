import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function strictProdCspAndSw(): Plugin {
  const csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";
  return {
    name: 'strict-prod-csp-and-sw',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
    },
    closeBundle() {
      const swPath = path.resolve('dist', 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const assetsDir = path.resolve('dist', 'assets');
      const assets = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).map((f) => `/assets/${f}`) : [];
      const urls = ['/', '/index.html', '/about.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', ...assets];
      const swSrc = fs.readFileSync(swPath, 'utf8')
        .replace('__CACHE_NAME__', `smart-ledger-${Date.now()}`)
        .replace('__PRECACHE_URLS__', JSON.stringify(urls));
      fs.writeFileSync(swPath, swSrc, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), strictProdCspAndSw()],
  server: { host: '127.0.0.1', strictPort: true, fs: { strict: true } },
  build: { outDir: 'dist', sourcemap: false },
});
