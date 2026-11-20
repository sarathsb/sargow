/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/**
 * The approved Sargow mark lives once, in apps/admin/public (docs/design/brand.md). This plugin
 * serves it at /brand/sargow-mark.svg in dev and writes it to dist/brand/ on build, so the site
 * never keeps its own copy.
 */
const BRAND_FILES = {
  'brand/sargow-mark.svg': fileURLToPath(new URL('../admin/public/favicon.svg', import.meta.url)),
};

const brandAssets = (): Plugin => ({
  name: 'sargow-brand-assets',
  configureServer(server) {
    for (const [publicPath, source] of Object.entries(BRAND_FILES)) {
      server.middlewares.use(`/${publicPath}`, (_req, res) => {
        res.setHeader('Content-Type', 'image/svg+xml');
        res.end(readFileSync(source));
      });
    }
  },
  generateBundle() {
    for (const [fileName, source] of Object.entries(BRAND_FILES)) {
      this.emitFile({ type: 'asset', fileName, source: readFileSync(source) });
    }
  },
});

export default defineConfig({
  plugins: [brandAssets()],
  server: { port: 5174 },
  preview: { port: 4174 },
  build: { target: 'es2020' },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
