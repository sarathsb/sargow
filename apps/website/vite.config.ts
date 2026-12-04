/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { localizeHtml, PAGES, type PageId } from './src/localize';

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

const pageIds = Object.keys(PAGES) as PageId[];
const sourceOf = (page: PageId) => fileURLToPath(new URL(`./${PAGES[page].file}`, import.meta.url));

/**
 * Writes each page's Malayalam twin (/ml/, /ml/sslc/, /ml/psc/) from the built English page
 * (src/localize.ts), and serves them in dev. Every language is real HTML for search engines.
 */
const malayalamPages = (): Plugin => ({
  name: 'sargow-ml-pages',
  // Run after Vite has emitted the built HTML pages.
  enforce: 'post',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = (req.url ?? '').split('?')[0].replace(/index\.html$/, '');
      const page = pageIds.find((id) => path === `/ml${PAGES[id].path}` || `${path}/` === `/ml${PAGES[id].path}`);
      if (!page) return next();
      try {
        const html = await server.transformIndexHtml(`/ml${PAGES[page].path}`, localizeHtml(readFileSync(sourceOf(page), 'utf8'), 'ml', page));
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(html);
      } catch (err) {
        next(err);
      }
    });
  },
  generateBundle(_options, bundle) {
    for (const page of pageIds) {
      const built = bundle[PAGES[page].file];
      if (!built || built.type !== 'asset') continue;
      this.emitFile({ type: 'asset', fileName: `ml/${PAGES[page].file}`, source: localizeHtml(String(built.source), 'ml', page) });
    }
  },
});

export default defineConfig({
  plugins: [brandAssets(), malayalamPages()],
  server: { port: 5174 },
  preview: { port: 4174 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: {
        ...Object.fromEntries(pageIds.map((id) => [id, sourceOf(id)])),
        // Family-invite landing page: noindex, bilingual client-side, not part of PAGES/sitemap.
        join: fileURLToPath(new URL('./join/index.html', import.meta.url)),
        'delete-account': fileURLToPath(new URL('./delete-account/index.html', import.meta.url)),
      },
    },
  },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
