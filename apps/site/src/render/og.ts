import { writeFileSync } from 'node:fs';
import { letter } from './line';
import { contents } from './pages';

/** Writes one HTML card per language to the folder given; screenshot each at 1200x630 into public/brand. */
const [, , folder, css] = process.argv;
for (const lang of ['en', 'ml'] as const) {
  const { h1, h1Sub } = contents[lang].home;
  writeFileSync(`${folder}/og-${lang}.html`, `<!doctype html><html lang="${lang}"><meta charset="utf-8"><link rel="stylesheet" href="${css}"><style>*{animation:none!important}.letter{color:#fff}</style><body class="${lang}" style="width:1200px;height:630px;background:#16bde0;overflow:hidden">
<p lang="en" style="position:absolute;left:64px;top:46px;font-size:40px;font-weight:760">Sargow</p>
<h1 style="position:absolute;left:62px;top:112px;width:${lang === 'en' ? 760 : 980}px;font-size:${lang === 'en' ? 128 : 88}px;line-height:${lang === 'en' ? 0.92 : 1.15};font-weight:780;letter-spacing:-.035em">${h1}</h1>
<p style="position:absolute;left:64px;bottom:54px;width:470px;font-size:34px;font-weight:600;line-height:1.25">${h1Sub}</p>
<div style="position:absolute;right:60px;bottom:50px;width:500px">${letter}</div></body></html>`);
}
