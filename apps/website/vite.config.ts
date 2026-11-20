/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { localizeHtml } from './src/localize';

/**
 * The approved Sargow mark lives once, in apps/admin/public (docs/design/brand.md). This plugin
 * serves it at /brand/sargow-mark.svg in dev and writes it to dist/brand/ on build, so the site
 * never keeps its own copy. (PNG renders for social cards and app icons live in public/brand/.)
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

/**
 * Writes the Malayalam page to /ml/index.html from the built English page (src/localize.ts), and
 * serves it at /ml/ in dev. Both languages are then real HTML for search engines and link previews.
 */
const malayalamPage = (): Plugin => ({
  name: 'sargow-ml-page',
  // Run after Vite has emitted the built index.html.
  enforce: 'post',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = (req.url ?? '').split('?')[0];
      if (path !== '/ml' && path !== '/ml/' && path !== '/ml/index.html') return next();
      try {
        const source = readFileSync(fileURLToPath(new URL('./index.html', import.meta.url)), 'utf8');
        const html = await server.transformIndexHtml('/ml/', localizeHtml(source, 'ml'));
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(html);
      } catch (err) {
        next(err);
      }
    });
  },
  generateBundle(_options, bundle) {
    const page = bundle['index.html'];
    if (!page || page.type !== 'asset') return;
    this.emitFile({ type: 'asset', fileName: 'ml/index.html', source: localizeHtml(String(page.source), 'ml') });
  },
});

export default defineConfig({
  plugins: [brandAssets(), malayalamPage()],
  server: { port: 5174 },
  preview: { port: 4174 },
  build: { target: 'es2020', chunkSizeWarningLimit: 800 },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
