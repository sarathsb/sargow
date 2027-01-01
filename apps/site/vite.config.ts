/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import type { Lang } from './src/content/types';
import { pageIds, pathFor, settingsFrom, type Settings } from './src/render/config';
import { llmsText, renderPage, sitemap, type Assets } from './src/render/pages';

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const markFile = file('../admin/public/favicon.svg');
const langs: Lang[] = ['en', 'ml'];

/** Renders every page to plain HTML. The stylesheet goes inline, so the first paint needs one request plus one font. */
const pages = (settings: Settings): Plugin => ({
  name: 'sargow-pages',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = (req.url ?? '').split('?')[0];
      const send = (type: string, body: string | Buffer) => { res.setHeader('Content-Type', `${type}; charset=utf-8`); res.end(body); };
      if (path === '/brand/sargow-mark.svg') return send('image/svg+xml', readFileSync(markFile));
      if (path === '/sitemap.xml') return send('application/xml', sitemap());
      if (path === '/llms.txt') return send('text/plain', llmsText());
      for (const lang of langs) for (const page of pageIds) {
        if (path !== pathFor(page, lang)) continue;
        const html = renderPage(page, lang, settings, { head: '', tail: '<script type="module" src="/src/client/main.ts"></script>' });
        try { return send('text/html', await server.transformIndexHtml(path, html)); } catch (error) { return next(error); }
      }
      next();
    });
  },
  generateBundle(_options, bundle) {
    const entry = Object.values(bundle).find((item) => item.type === 'chunk' && item.isEntry && item.name === 'main');
    if (!entry || entry.type !== 'chunk') throw new Error('The main script is missing from the build.');
    const names = [...(entry.viteMetadata?.importedCss ?? [])];
    const css = names.map((name) => { const item = bundle[name]; return item?.type === 'asset' ? String(item.source) : ''; }).join('');
    if (!css) throw new Error('The stylesheet is missing from the build.');
    const font = (part: string) => Object.keys(bundle).find((name) => name.includes(part) && name.endsWith('.woff2'));
    const preload = (name?: string) => (name ? `<link rel="preload" href="/${name}" as="font" type="font/woff2" crossorigin>` : '');
    for (const lang of langs) {
      const assets: Assets = {
        head: `${preload(font('montserrat-latin-wght'))}${lang === 'ml' ? preload(font('noto-sans-malayalam-malayalam-wght')) : ''}<style>${css}</style>`,
        tail: `<script type="module" src="/${entry.fileName}"></script>`,
      };
      for (const page of pageIds) this.emitFile({ type: 'asset', fileName: `${pathFor(page, lang).slice(1)}index.html`, source: renderPage(page, lang, settings, assets) });
    }
    for (const name of names) delete bundle[name];
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() });
    this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsText() });
    this.emitFile({ type: 'asset', fileName: 'brand/sargow-mark.svg', source: readFileSync(markFile) });
  },
});

export default defineConfig(({ mode }) => ({
  appType: 'mpa',
  plugins: [pages(settingsFrom(loadEnv(mode, file('.'), 'VITE_')))],
  server: { port: 5176, strictPort: true },
  preview: { port: 4176, strictPort: true },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rolldownOptions: { input: { main: file('src/client/main.ts'), join: file('join/index.html'), 'delete-account': file('delete-account/index.html') } },
  },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
}));
