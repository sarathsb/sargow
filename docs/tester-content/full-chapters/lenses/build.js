// Builds the full Lenses chapter (SSLC Physics) as phone-sized PDFs.
//   node build.js            draft for a teacher: banner + checklist page
//   node build.js --final    student copy, after a teacher has approved it
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const FINAL = process.argv.includes('--final');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// ── Optics: every diagram and every answer comes from 1/f = 1/v − 1/u ──────
const imageAt = (f, u) => { const p = 1 / f + 1 / u; return Math.abs(p) < 1e-9 ? Infinity : 1 / p; };
const FONTS = 'file:///' + path.resolve(__dirname, '../../../../node_modules/@fontsource-variable/anek-malayalam/files').replace(/\\/g, '/');
const near = (a, b, what) => { if (!(a === b || Math.abs(a - b) < 0.05)) throw Error(`${what}: expected ${b}, got ${a}`); };
const sum = (what, f, u, v, m) => { near(imageAt(f, u), v, what + ' v'); if (m !== undefined) near(v / u, m, what + ' m'); };
sum('example 1', 20, -30, 60, -2);
sum('example 2', 10, -6, -15, 2.5);
sum('example 3', -15, -30, -10, 1 / 3);
near(100 / 25, 4, 'example 4a'); near(100 / -2.5, -40, 'example 4b');
near(100 / 20 + 100 / -50, 3, 'example 5'); near(100 / 3, 33.3, 'example 5 f');
sum('3 mark sum', 20, -40, 40, -1);
sum('5 mark sum', 15, -20, 60, -3);
sum('try 1', 12, -36, 18, -0.5); sum('try 2', 20, -10, -20, 2); sum('try 3', -20, -20, -10, 0.5);
near(100 / 50, 2, 'try 4'); near(100 / (6 - 2), 25, 'try 5'); sum('try 6', 10, -20, 20, -1);

function chapter(lang) {
  const t = (en, ml) => (lang === 'en' ? en : ml);
  const fr = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
  const C = { ray1: '#1255A5', ray2: '#6A2FB3', obj: '#071B35', img: '#C2410C', lens: '#16BDE0' };

  const lensShape = (x, y, h, convex) => convex
    ? `<path d="M${x} ${y - h} Q${x + 15} ${y} ${x} ${y + h} Q${x - 15} ${y} ${x} ${y - h}Z" class="lens"/>`
    : `<path d="M${x - 9} ${y - h} Q${x + 3} ${y} ${x - 9} ${y + h} L${x + 9} ${y + h} Q${x - 3} ${y} ${x + 9} ${y - h}Z" class="lens"/>`;
  const line = (x1, y1, x2, y2, c, dash) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="1.6" ${dash ? 'stroke-dasharray="4 3" opacity=".75"' : ''}/>`;
  const ray = (x1, y1, x2, y2, c) => {
    const a = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, mx = x1 + (x2 - x1) * 0.45, my = y1 + (y2 - y1) * 0.45;
    return line(x1, y1, x2, y2, c) + `<path d="M4 0 L-4 -3.4 L-4 3.4Z" fill="${c}" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${a.toFixed(1)})"/>`;
  };
  const arrow = (x, y0, y1, c, dash) => { const s = y1 < y0 ? 1 : -1; return line(x, y0, x, y1 + s * 5, c, dash).replace('1.6', '2.6') + `<path d="M${x} ${y1} l-4.5 ${s * 8} h9Z" fill="${c}"/>`; };
  const label = (x, y, s, c = '#071B35', anchor = 'middle') => `<text x="${x}" y="${y}" fill="${c}" text-anchor="${anchor}">${s}</text>`;
  const svg = (w, h, body, alt) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${alt}">${body}</svg>`;

  // Object at u in front of a lens of focal length f. ho is the drawn height.
  function rays({ f, u, ho, x0, x1, h = 130, axis = 65, alt }) {
    const W = 360, X = (x) => ((x - x0) / (x1 - x0)) * W, Y = (y) => axis - y;
    const v = imageAt(f, u), far = !isFinite(v), hi = far ? 0 : (ho * v) / u, F = Math.abs(f);
    let s = line(0, axis, W, axis, '#94A3B8') + lensShape(X(0), axis, axis - 8, f > 0);
    for (const [p, n] of [[-F, 'F'], [F, 'F'], [-2 * F, '2F'], [2 * F, '2F']])
      if (p > x0 + 1 && p < x1 - 1) s += `<circle cx="${X(p)}" cy="${axis}" r="2.2" fill="#071B35"/>` + label(X(p) - (p > 0 ? (Math.abs(p - v) < 0.5 ? 13 : 8) : 0), axis + 13, n, '#475569');
    s += label(X(0) - 9, axis + 13, 'O');
    const out = (y0, slope, c) => {
      let end = x1; const lim = (axis - 4);
      if (Math.abs(y0 + slope * end) > lim) end = (Math.sign(slope) * lim - y0) / slope;
      s += ray(X(0), Y(y0), X(end), Y(y0 + slope * end), c);
      if (!far && v < 0) s += line(X(0), Y(y0), X(v), Y(hi), c, true);
    };
    s += ray(X(u), Y(ho), X(0), Y(ho), C.ray1); out(ho, far ? ho / u : (hi - ho) / v, C.ray1);
    s += ray(X(u), Y(ho), X(0), Y(0), C.ray2); out(0, ho / u, C.ray2);
    s += arrow(X(u), axis, Y(ho), C.obj) + label(X(u), v < 0 && f > 0 ? axis + 13 : Y(ho) - 5, t('Object', 'വസ്തു'));
    if (!far) s += arrow(X(v), axis, Y(hi), C.img, v < 0) + label(X(v), hi < 0 ? axis - 6 : f < 0 ? axis + 27 : Y(hi) - 5, t('Image', 'പ്രതിബിംബം'), C.img);
    return svg(W, h, s, alt);
  }
  function parallel(convex) {
    const W = 360, axis = 62, xl = 160, F = 90; let s = line(0, axis, W, axis, '#94A3B8') + lensShape(xl, axis, 52, convex);
    for (const y of [-36, -18, 18, 36]) {
      s += ray(20, axis + y, xl, axis + y, C.ray1);
      if (convex) { const k = 1.7; s += ray(xl, axis + y, xl + F * k, axis + y - y * k, C.ray1); }
      else { const r = 0.45; s += ray(xl, axis + y, xl + F * r * 1.0, axis + y * (1 + r), C.ray1) + line(xl, axis + y, xl - F, axis, C.ray1, true); }
    }
    const fx = convex ? xl + F : xl - F;
    s += `<circle cx="${fx}" cy="${axis}" r="3" fill="${C.img}"/>` + label(fx, axis + 16, 'F', C.img) + label(xl, axis + 12, 'O');
    s += line(xl, 118, fx, 118, '#475569') + label((xl + fx) / 2, 130, `f`, '#475569');
    return svg(W, 134, s, t('Rays parallel to the axis', 'അക്ഷത്തിന് സമാന്തരമായ രശ്മികൾ'));
  }
  const signs = svg(360, 120,
    line(10, 60, 350, 60, '#94A3B8') + lensShape(180, 60, 48, true) + label(180, 74, 'O') +
    ray(20, 28, 110, 28, C.ray1) + label(65, 20, t('light comes in', 'പ്രകാശം വരുന്ന ദിശ'), C.ray1) +
    ray(172, 92, 40, 92, C.img) + label(95, 108, t('against the light: −', 'എതിർദിശ: −'), C.img) +
    ray(188, 92, 320, 92, '#15803D') + label(262, 108, t('along the light: +', 'പ്രകാശദിശ: +'), '#15803D') +
    arrow(296, 60, 26, '#15803D') + label(309, 40, t('up +', 'മുകളിൽ +'), '#15803D', 'start'), t('Sign rule', 'ചിഹ്നനിയമം'));

  const fig = (s, cap) => `<figure>${s}<figcaption>${cap}</figcaption></figure>`;
  const box = (cls, title, body) => `<div class="box ${cls}"><h4>${title}</h4>${body}</div>`;
  const steps = (...x) => `<ol class="steps">${x.map((s) => `<li>${s}</li>`).join('')}</ol>`;
  const ul = (...x) => `<ul>${x.map((s) => `<li>${s}</li>`).join('')}</ul>`;
  const table = (head, ...rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
  const mk = (n) => `<b class="mk">${n}</b>`;
  const qa = (marks, q, a) => `<div class="qa"><p class="q"><span class="tag">${marks} ${t(marks > 1 ? 'marks' : 'mark', 'മാർക്ക്')}</span> ${q}</p><div class="a">${a}</div></div>`;
  const lensEq = `${fr(1, 'f')} = ${fr(1, 'v')} − ${fr(1, 'u')}`;
  const invEq = `${fr(1, 'v')} = ${fr(1, 'f')} + ${fr(1, 'u')}`;

  const real = t('real, inverted', 'യഥാർഥം, തലകീഴായത്'), virt = t('virtual, upright', 'മിഥ്യ, നിവർന്നത്');
  const cases = [
    [t('Beyond 2F', '2F ന് അപ്പുറം'), { f: 10, u: -30, ho: 42, x0: -36, x1: 24 }, t('Between F and 2F on the other side', 'മറുവശത്ത് F നും 2F നും ഇടയിൽ'), t('smaller', 'ചെറുത്'), real, t('camera, eye', 'ക്യാമറ, കണ്ണ്')],
    [t('At 2F', '2F ൽ'), { f: 10, u: -20, ho: 40, x0: -28, x1: 28 }, t('At 2F on the other side', 'മറുവശത്ത് 2F ൽ'), t('same size', 'ഒരേ വലുപ്പം'), real, t('photocopier (same-size copy)', 'ഫോട്ടോകോപ്പിയർ (അതേ വലുപ്പം)')],
    [t('Between F and 2F', 'F നും 2F നും ഇടയിൽ'), { f: 10, u: -15, ho: 26, x0: -24, x1: 42 }, t('Beyond 2F on the other side', 'മറുവശത്ത് 2F ന് അപ്പുറം'), t('bigger', 'വലുത്'), real, t('projector', 'പ്രൊജക്ടർ')],
    [t('At F', 'F ൽ'), { f: 10, u: -10, ho: 36, x0: -26, x1: 26 }, t('At infinity: the rays leave parallel', 'അനന്തതയിൽ: രശ്മികൾ സമാന്തരമായി പോകുന്നു'), t('very big', 'വളരെ വലുത്'), real, t('searchlight (lamp at F)', 'സെർച്ച് ലൈറ്റ് (വിളക്ക് F ൽ)')],
    [t('Between F and O', 'F നും O യ്ക്കും ഇടയിൽ'), { f: 10, u: -6, ho: 19, x0: -24, x1: 24 }, t('On the same side as the object', 'വസ്തുവിന്റെ അതേ വശത്ത്'), t('bigger', 'വലുത്'), virt, t('magnifying glass', 'ഭൂതക്കണ്ണാടി')],
  ];

  const face = (sub, range) => `@font-face{font-family:Anek;font-weight:100 800;src:url("${FONTS}/anek-malayalam-${sub}-wght-normal.woff2");unicode-range:${range}}`;
  const font = t('"Nirmala UI"', 'Anek,"Nirmala UI"');
  const html = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${t('Lenses: full chapter', 'ലെൻസുകൾ: പൂർണ്ണ അധ്യായം')}</title><style>${face('malayalam', 'U+0D00-0D7F,U+200C-200D,U+25CC') + face('latin', 'U+0000-00FF,U+2212')}
@page{size:148mm 210mm;margin:11mm 10mm 12mm;@bottom-center{content:"Sargow · ${t('Lenses', 'ലെൻസുകൾ')} · " counter(page);font:8pt ${font};color:#64748B}}
*{box-sizing:border-box}body{font:${t('10.8pt/1.5', '10.4pt/1.62')} ${font},sans-serif;color:#0F172A;margin:0;-webkit-print-color-adjust:exact}
h1{font-size:25pt;line-height:1.15;margin:0;color:#fff}h2{font-size:15pt;color:#1255A5;margin:17pt 0 5pt;break-after:avoid;border-bottom:2px solid #16BDE0;padding-bottom:2pt}
h3{font-size:11.8pt;margin:11pt 0 3pt;break-after:avoid;color:#071B35}h4{margin:0 0 3pt;font-size:10.8pt}p{margin:4pt 0}ul,ol{margin:4pt 0;padding-left:16pt;break-inside:avoid}li{margin:2pt 0}
.cover{background:#071B35;color:#E2E8F0;border-radius:14px;padding:16pt;margin-bottom:9pt}.cover small{color:#16BDE0;font-weight:700}
.draft{background:#FEF3C7;border:1.5px solid #D97706;border-radius:8px;padding:6pt 9pt;margin-bottom:8pt;font-weight:600}
figure{margin:7pt 0;break-inside:avoid;border:1px solid #CBD5E1;border-radius:10px;padding:6pt 6pt 4pt;background:#fff}svg{display:block;width:100%}svg text{font:600 9.5px ${font}}.lens{fill:#16BDE033;stroke:#16BDE0;stroke-width:1.5}
figcaption{font-size:9.4pt;color:#334155;text-align:center;margin-top:2pt}
.box{break-inside:avoid;border-radius:10px;padding:7pt 9pt;margin:8pt 0;border-left:4px solid}.key{background:#E8F1FB;border-color:#1255A5}.ex{background:#F5F0FC;border-color:#6A2FB3}.warn{background:#FFF1E8;border-color:#C2410C}
.formula{text-align:center;font-size:14pt;font-weight:600;margin:6pt 0}.fr{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.15;font-size:.92em;margin:0 2pt}.fr span:first-child{border-bottom:1.2px solid;padding:0 3pt}
.steps li{margin:4pt 0}.ans{font-weight:700;color:#15803D}
table{width:100%;border-collapse:collapse;font-size:9.3pt;margin:6pt 0;break-inside:avoid}th{background:#071B35;color:#fff;text-align:left}td,th{padding:4pt 5pt;border:1px solid #CBD5E1;vertical-align:top}
.qa{break-inside:avoid;margin:8pt 0;border:1px solid #CBD5E1;border-radius:10px;padding:6pt 9pt}.q{font-weight:600;margin-top:0}.tag{background:#1255A5;color:#fff;border-radius:20px;padding:1pt 7pt;font-size:8.6pt;white-space:nowrap}.a{border-top:1px dashed #94A3B8;padding-top:3pt}
.mk{float:right;color:#C2410C;font-size:9pt;margin-left:6pt}.a p,.a li{clear:right}.page{break-before:page}.check li{list-style:"☐ ";margin:6pt 0}
</style><body>
${FINAL ? '' : `<div class="draft">${t('Draft for a teacher to check. Not for students yet.', 'അധ്യാപകർ പരിശോധിക്കാനുള്ള കരട്. വിദ്യാർഥികൾക്ക് നൽകിയിട്ടില്ല.')}</div>`}
<div class="cover"><small>${t('SSLC · CLASS 10 · PHYSICS', 'എസ്.എസ്.എൽ.സി · ക്ലാസ് 10 · ഫിസിക്സ്')}</small><h1>${t('Lenses', 'ലെൻസുകൾ')}</h1>
<p>${t('Ray diagrams, worked sums and exam answers in one place.', 'രശ്മിചിത്രങ്ങളും കണക്കുകളും പരീക്ഷാ ഉത്തരങ്ങളും ഒരിടത്ത്.')}</p></div>
<h3>${t('After this chapter you can', 'ഈ അധ്യായം കഴിഞ്ഞാൽ നിങ്ങൾക്ക്')}</h3>
${ul(t('draw the image formed by any lens', 'ഏത് ലെൻസും ഉണ്ടാക്കുന്ന പ്രതിബിംബം വരയ്ക്കാം'), t('solve sums with the lens equation without sign mistakes', 'ചിഹ്നം തെറ്റാതെ ലെൻസ് സമവാക്യം ഉപയോഗിച്ച് കണക്ക് ചെയ്യാം'), t('find magnification and power', 'ആവർധനവും പവറും കണ്ടെത്താം'), t('write answers worth 2, 3 and 5 marks', '2, 3, 5 മാർക്കിന്റെ ഉത്തരങ്ങൾ എഴുതാം'))}

<h2>1. ${t('What is a lens?', 'എന്താണ് ലെൻസ്?')}</h2>
<p>${t('Hold a magnifying glass over this page and the letters grow. Hold it near a wall that faces a window, and a small upside-down window appears on the wall. The same piece of glass does both. This chapter explains why.', 'ഒരു ഭൂതക്കണ്ണാടി ഈ പേജിനു മുകളിൽ പിടിച്ചാൽ അക്ഷരങ്ങൾ വലുതായി കാണാം. അതേ ഭൂതക്കണ്ണാടി ജനലിൽ നിന്ന് അകലെ, ചുമരിനടുത്ത് പിടിച്ചാൽ ജനലിന്റെ ചെറിയ, തലകീഴായ പ്രതിബിംബം ചുമരിൽ കാണാം. രണ്ടും ചെയ്യുന്നത് ഒരേ ലെൻസാണ്. എന്തുകൊണ്ടെന്ന് ഈ അധ്യായത്തിൽ പഠിക്കാം.')}</p>
<p>${t('A <b>lens</b> is a transparent material with one or two curved (spherical) surfaces. Light bends (refracts) as it goes into the lens and again as it comes out.', 'ഒന്നോ രണ്ടോ ഗോളീയ പ്രതലങ്ങളുള്ള സുതാര്യ വസ്തുവാണ് <b>ലെൻസ്</b>. ലെൻസിലേക്ക് കടക്കുമ്പോഴും പുറത്തേക്ക് വരുമ്പോഴും പ്രകാശത്തിന് അപവർത്തനം സംഭവിക്കുന്നു.')}</p>
${table(['', t('Convex lens', 'കോൺവെക്സ് ലെൻസ്'), t('Concave lens', 'കോൺകേവ് ലെൻസ്')],
    [t('Shape', 'ആകൃതി'), t('thicker in the middle', 'മധ്യഭാഗം കട്ടി കൂടിയത്'), t('thinner in the middle', 'മധ്യഭാഗം കട്ടി കുറഞ്ഞത്')],
    [t('Parallel rays', 'സമാന്തര രശ്മികൾ'), t('meet at a point (converge)', 'ഒരു ബിന്ദുവിൽ കൂടിച്ചേരുന്നു (സംവ്രജനം)'), t('spread out (diverge)', 'അകന്നു പോകുന്നു (വിവ്രജനം)')],
    [t('Principal focus', 'മുഖ്യ ഫോക്കസ്'), t('real', 'യഥാർഥം'), t('virtual', 'മിഥ്യ')],
    [t('Focal length sign', 'ഫോക്കസ് ദൂരത്തിന്റെ ചിഹ്നം'), '+', '−'])}
${fig(parallel(true), t('Convex lens: the rays really meet at F.', 'കോൺവെക്സ് ലെൻസ്: രശ്മികൾ F ൽ യഥാർഥത്തിൽ കൂടിച്ചേരുന്നു.'))}
${fig(parallel(false), t('Concave lens: the rays only seem to come from F.', 'കോൺകേവ് ലെൻസ്: രശ്മികൾ F ൽ നിന്ന് വരുന്നതായി തോന്നുക മാത്രം ചെയ്യുന്നു.'))}

<h2>2. ${t('Words you must know', 'അറിഞ്ഞിരിക്കേണ്ട പദങ്ങൾ')}</h2>
${ul(t('<b>Optic centre (O):</b> the midpoint of the lens.', '<b>പ്രകാശിക കേന്ദ്രം (O):</b> ലെൻസിന്റെ മധ്യബിന്ദു.'),
    t('<b>Centre of curvature:</b> the centre of the sphere that a lens surface is part of. A lens with two curved surfaces has two.', '<b>വക്രതാകേന്ദ്രം:</b> ലെൻസിന്റെ പ്രതലം ഏത് ഗോളത്തിന്റെ ഭാഗമാണോ ആ ഗോളത്തിന്റെ കേന്ദ്രം. രണ്ട് ഗോളീയ പ്രതലമുള്ള ലെൻസിന് രണ്ട് വക്രതാകേന്ദ്രങ്ങളുണ്ട്.'),
    t('<b>Principal axis:</b> the straight line through the optic centre and the centres of curvature.', '<b>മുഖ്യ അക്ഷം:</b> പ്രകാശിക കേന്ദ്രത്തിലൂടെയും വക്രതാകേന്ദ്രങ്ങളിലൂടെയും കടന്നുപോകുന്ന നേർരേഖ.'),
    t('<b>Principal focus (F):</b> rays parallel and close to the principal axis meet at this point after a convex lens, or seem to spread from it after a concave lens. There is one on each side.', '<b>മുഖ്യ ഫോക്കസ് (F):</b> മുഖ്യ അക്ഷത്തിന് സമാന്തരമായും സമീപത്തായും വരുന്ന രശ്മികൾ കോൺവെക്സ് ലെൻസിലൂടെ കടന്ന് കൂടിച്ചേരുന്ന ബിന്ദു. കോൺകേവ് ലെൻസിൽ രശ്മികൾ ഈ ബിന്ദുവിൽ നിന്ന് വരുന്നതായി തോന്നുന്നു. ഇരുവശത്തും ഓരോ ഫോക്കസ് ഉണ്ട്.'),
    t('<b>Focal length (f):</b> the distance from O to F.', '<b>ഫോക്കസ് ദൂരം (f):</b> O യിൽ നിന്ന് F ലേക്കുള്ള ദൂരം.'))}
${table([t('Real image', 'യഥാർഥ പ്രതിബിംബം'), t('Virtual image', 'മിഥ്യാ പ്രതിബിംബം')],
    [t('Rays really meet', 'രശ്മികൾ യഥാർഥത്തിൽ കൂടിച്ചേരുന്നു'), t('Rays only seem to meet', 'രശ്മികൾ കൂടിച്ചേരുന്നതായി തോന്നുക മാത്രം')],
    [t('Can be caught on a screen', 'സ്ക്രീനിൽ പതിപ്പിക്കാം'), t('Cannot be caught on a screen', 'സ്ക്രീനിൽ പതിപ്പിക്കാനാവില്ല')],
    [t('Inverted (single lens)', 'തലകീഴായത് (ഒറ്റ ലെൻസിൽ)'), t('Upright (single lens)', 'നിവർന്നത് (ഒറ്റ ലെൻസിൽ)')])}

<h2>3. ${t('Three rules for ray diagrams', 'രശ്മിചിത്രത്തിന് മൂന്ന് നിയമങ്ങൾ')}</h2>
${steps(t('A ray <b>parallel to the axis</b> goes through F after a convex lens. After a concave lens it seems to come from F.', '<b>അക്ഷത്തിന് സമാന്തരമായ</b> രശ്മി കോൺവെക്സ് ലെൻസിനു ശേഷം F ലൂടെ കടന്നുപോകുന്നു. കോൺകേവ് ലെൻസിൽ അത് F ൽ നിന്ന് വരുന്നതായി തോന്നുന്നു.'),
    t('A ray <b>through O</b> goes straight on.', '<b>O യിലൂടെയുള്ള</b> രശ്മി വ്യതിചലിക്കാതെ നേരെ പോകുന്നു.'),
    t('A ray <b>through F</b> comes out of a convex lens parallel to the axis.', '<b>F ലൂടെ</b> വരുന്ന രശ്മി കോൺവെക്സ് ലെൻസിനു ശേഷം അക്ഷത്തിന് സമാന്തരമായി പോകുന്നു.'))}
${box('key', t('Any two rays are enough', 'ഏതെങ്കിലും രണ്ട് രശ്മി മതി'), `<p>${t('Draw two rays from the top of the object. The top of the image is where they meet. These notes use rule 1 (blue) and rule 2 (purple).', 'വസ്തുവിന്റെ മുകളറ്റത്തു നിന്ന് രണ്ട് രശ്മി വരയ്ക്കുക. അവ കൂടിച്ചേരുന്നിടത്താണ് പ്രതിബിംബത്തിന്റെ അറ്റം. ഇവിടെ നിയമം 1 (നീല), നിയമം 2 (പർപ്പിൾ) ഉപയോഗിക്കുന്നു.')}</p>`)}

<h2>4. ${t('Images formed by a convex lens', 'കോൺവെക്സ് ലെൻസിലെ പ്രതിബിംബങ്ങൾ')}</h2>
<p>${t('Watch what happens as the object moves closer to the lens: the image moves away and grows.', 'വസ്തു ലെൻസിനോട് അടുക്കുമ്പോൾ പ്രതിബിംബം അകന്നുപോവുകയും വലുതാവുകയും ചെയ്യുന്നത് ശ്രദ്ധിക്കുക.')}</p>
${cases.map(([pos, d, where, size, nature], i) => fig(rays({ ...d, alt: pos }), `<b>${i + 1}. ${t('Object', 'വസ്തു')}: ${pos}</b><br>${where}; ${size}, ${nature}.`)).join('')}
${table([t('Object', 'വസ്തു'), t('Image', 'പ്രതിബിംബം'), t('Size', 'വലുപ്പം'), t('Nature', 'സ്വഭാവം'), t('Used in', 'ഉപയോഗം')],
    [t('Very far away', 'വളരെ അകലെ'), t('At F', 'F ൽ'), t('very small', 'വളരെ ചെറുത്'), real, t('telescope objective', 'ടെലിസ്കോപ്പിലെ ഒബ്ജക്ടീവ്')],
    ...cases.map(([p, , w, s, n, use]) => [p, w, s, n, use]))}

<h2>5. ${t('Image formed by a concave lens', 'കോൺകേവ് ലെൻസിലെ പ്രതിബിംബം')}</h2>
<p>${t('Wherever you place a real object, the image is <b>virtual, upright and smaller</b>. It lies between O and F on the same side as the object.', 'വസ്തു എവിടെ വച്ചാലും പ്രതിബിംബം <b>മിഥ്യയും നിവർന്നതും ചെറുതും</b> ആയിരിക്കും. അത് വസ്തുവിന്റെ അതേ വശത്ത് O യ്ക്കും F നും ഇടയിലാണ്.')}</p>
${fig(rays({ f: -10, u: -20, ho: 46, x0: -28, x1: 16, alt: t('Concave lens', 'കോൺകേവ് ലെൻസ്') }), t('Dashed lines show where the rays seem to come from.', 'രശ്മികൾ എവിടെ നിന്ന് വരുന്നതായി തോന്നുന്നു എന്ന് കുത്തുവരകൾ കാണിക്കുന്നു.'))}

<h2>6. ${t('The sign rule', 'ചിഹ്നനിയമം')}</h2>
<p>${t('Measure every distance from the optic centre.', 'എല്ലാ ദൂരവും പ്രകാശിക കേന്ദ്രത്തിൽ നിന്ന് അളക്കുക.')}</p>
${fig(signs, t('New Cartesian sign convention', 'ന്യൂ കാർട്ടീഷ്യൻ ചിഹ്നരീതി'))}
${ul(t('<b>u</b> is always − for a real object.', 'യഥാർഥ വസ്തുവിന് <b>u</b> എപ്പോഴും −.'), t('<b>f</b> is + for convex and − for concave.', '<b>f</b> കോൺവെക്സിന് +, കോൺകേവിന് −.'), t('<b>v</b> is + for a real image and − for a virtual image.', '<b>v</b> യഥാർഥ പ്രതിബിംബത്തിന് +, മിഥ്യാ പ്രതിബിംബത്തിന് −.'), t('Heights above the axis are +, below are −.', 'അക്ഷത്തിനു മുകളിലുള്ള ഉയരം +, താഴെ −.'))}

<h2>7. ${t('Lens equation and magnification', 'ലെൻസ് സമവാക്യവും ആവർധനവും')}</h2>
${box('key', t('Lens equation', 'ലെൻസ് സമവാക്യം'), `<div class="formula">${lensEq}</div><p>${t('To find v, use it like this:', 'v കണ്ടെത്താൻ ഇങ്ങനെ എഴുതാം:')} &nbsp;${invEq}</p><p>${t('u = object distance, v = image distance, f = focal length', 'u = വസ്തുവിലേക്കുള്ള ദൂരം, v = പ്രതിബിംബത്തിലേക്കുള്ള ദൂരം, f = ഫോക്കസ് ദൂരം')}</p>`)}
${box('key', t('Magnification', 'ആവർധനം'), `<div class="formula">m = ${fr('h<sub>i</sub>', 'h<sub>o</sub>')} = ${fr('v', 'u')}</div>${ul(t('m negative: real and inverted. m positive: virtual and upright.', 'm നെഗറ്റീവ്: യഥാർഥം, തലകീഴായത്. m പോസിറ്റീവ്: മിഥ്യ, നിവർന്നത്.'), t('Ignore the sign for size: more than 1 is bigger, less than 1 is smaller.', 'വലുപ്പത്തിന് ചിഹ്നം നോക്കേണ്ട: 1 ൽ കൂടുതൽ എങ്കിൽ വലുത്, കുറവെങ്കിൽ ചെറുത്.'))}`)}
${box('ex', t('Example 1: real image', 'ഉദാഹരണം 1: യഥാർഥ പ്രതിബിംബം'), `<p>${t('An object 3 cm tall is 30 cm from a convex lens of focal length 20 cm. Find the position, size and nature of the image.', '20 cm ഫോക്കസ് ദൂരമുള്ള കോൺവെക്സ് ലെൻസിൽ നിന്ന് 30 cm അകലെ 3 cm ഉയരമുള്ള ഒരു വസ്തു വച്ചിരിക്കുന്നു. പ്രതിബിംബത്തിന്റെ സ്ഥാനവും വലുപ്പവും സ്വഭാവവും കണ്ടെത്തുക.')}</p>${steps(
      `${t('Signs', 'ചിഹ്നങ്ങൾ')}: f = +20 cm, u = −30 cm, h<sub>o</sub> = 3 cm`, `${fr(1, 'v')} = ${fr(1, 20)} + ${fr(1, '−30')} = ${fr('3 − 2', 60)} = ${fr(1, 60)}`, `<span class="ans">v = +60 cm</span>`, `m = ${fr('v', 'u')} = ${fr(60, '−30')} = −2`, `h<sub>i</sub> = m × h<sub>o</sub> = −2 × 3 = <span class="ans">−6 cm</span>`)}<p>${t('The image is 60 cm away on the other side, real, inverted and 6 cm tall.', 'പ്രതിബിംബം മറുവശത്ത് 60 cm അകലെയാണ്. അത് യഥാർഥവും തലകീഴായതും 6 cm ഉയരമുള്ളതുമാണ്.')}</p>`)}
${box('ex', t('Example 2: magnifying glass', 'ഉദാഹരണം 2: ഭൂതക്കണ്ണാടി'), `<p>${t('A stamp is 6 cm from a convex lens of focal length 10 cm. Where is the image and how much bigger is it?', '10 cm ഫോക്കസ് ദൂരമുള്ള കോൺവെക്സ് ലെൻസിൽ നിന്ന് 6 cm അകലെ ഒരു സ്റ്റാമ്പ് വച്ചിരിക്കുന്നു. പ്രതിബിംബം എവിടെ? എത്ര മടങ്ങ് വലുത്?')}</p>${steps(
      `f = +10 cm, u = −6 cm`, `${fr(1, 'v')} = ${fr(1, 10)} − ${fr(1, 6)} = ${fr('3 − 5', 30)} = −${fr(1, 15)}`, `<span class="ans">v = −15 cm</span>`, `m = ${fr('−15', '−6')} = <span class="ans">+2.5</span>`)}<p>${t('v is negative, so the image is virtual and on the same side as the stamp. It is upright and 2.5 times as big.', 'v നെഗറ്റീവ് ആയതിനാൽ പ്രതിബിംബം മിഥ്യയാണ്; സ്റ്റാമ്പിന്റെ അതേ വശത്താണ്. അത് നിവർന്നതും 2.5 മടങ്ങ് വലുതുമാണ്.')}</p>`)}
${box('ex', t('Example 3: concave lens', 'ഉദാഹരണം 3: കോൺകേവ് ലെൻസ്'), `<p>${t('An object is 30 cm from a concave lens of focal length 15 cm. Find v and m.', '15 cm ഫോക്കസ് ദൂരമുള്ള കോൺകേവ് ലെൻസിൽ നിന്ന് 30 cm അകലെ ഒരു വസ്തു ഉണ്ട്. v, m എന്നിവ കണ്ടെത്തുക.')}</p>${steps(
      `f = −15 cm, u = −30 cm`, `${fr(1, 'v')} = −${fr(1, 15)} − ${fr(1, 30)} = −${fr(3, 30)} = −${fr(1, 10)}`, `<span class="ans">v = −10 cm</span>`, `m = ${fr('−10', '−30')} = <span class="ans">+${fr(1, 3)}</span>`)}<p>${t('Virtual, upright and one third the size, as a concave lens always gives a smaller image.', 'മിഥ്യ, നിവർന്നത്, മൂന്നിലൊന്ന് വലുപ്പം. കോൺകേവ് ലെൻസ് എപ്പോഴും ചെറിയ പ്രതിബിംബമാണ് നൽകുന്നത്.')}</p>`)}

<h2>8. ${t('Power of a lens', 'ലെൻസിന്റെ പവർ')}</h2>
<p>${t('Power tells how strongly a lens bends light. A short focal length means a high power.', 'ഒരു ലെൻസിന് പ്രകാശത്തെ എത്രമാത്രം വ്യതിചലിപ്പിക്കാൻ കഴിയും എന്നതാണ് പവർ സൂചിപ്പിക്കുന്നത്. ഫോക്കസ് ദൂരം കുറയുമ്പോൾ പവർ കൂടുന്നു.')}</p>
${box('key', t('Power', 'പവർ'), `<div class="formula">P = ${fr(1, t('f in metres', 'f (മീറ്ററിൽ)'))} &nbsp; ${t('or', 'അഥവാ')} &nbsp; P = ${fr(100, t('f in cm', 'f (cm ൽ)'))}</div><p>${t('Unit: dioptre (D). Convex +, concave −. For thin lenses in contact, add the powers: P = P<sub>1</sub> + P<sub>2</sub>', 'യൂണിറ്റ്: ഡയോപ്റ്റർ (D). കോൺവെക്സ് +, കോൺകേവ് −. ചേർത്തുവച്ച നേർത്ത ലെൻസുകളുടെ പവറുകൾ കൂട്ടുക: P = P<sub>1</sub> + P<sub>2</sub>')}</p>`)}
${box('ex', t('Example 4: power and focal length', 'ഉദാഹരണം 4: പവറും ഫോക്കസ് ദൂരവും'), steps(`${t('A convex lens has f = 25 cm.', 'ഒരു കോൺവെക്സ് ലെൻസിന്റെ f = 25 cm.')} P = ${fr(100, 25)} = <span class="ans">+4 D</span>`, `${t('A spectacle lens is marked −2.5 D.', 'ഒരു കണ്ണട ലെൻസിന്റെ പവർ −2.5 D.')} f = ${fr(100, '−2.5')} = <span class="ans">−40 cm</span>. ${t('The minus sign shows it is concave.', 'മൈനസ് ചിഹ്നം അത് കോൺകേവ് ആണെന്ന് കാണിക്കുന്നു.')}`))}
${box('ex', t('Example 5: two lenses together', 'ഉദാഹരണം 5: രണ്ട് ലെൻസുകൾ ചേർത്തുവച്ചാൽ'), `<p>${t('A convex lens (f = 20 cm) touches a concave lens (f = 50 cm). Find the power and focal length of the pair.', 'ഒരു കോൺവെക്സ് ലെൻസും (f = 20 cm) ഒരു കോൺകേവ് ലെൻസും (f = 50 cm) ചേർത്തുവച്ചിരിക്കുന്നു. ആകെ പവറും ഫോക്കസ് ദൂരവും കണ്ടെത്തുക.')}</p>${steps(`P<sub>1</sub> = ${fr(100, 20)} = +5 D, &nbsp; P<sub>2</sub> = ${fr(100, '−50')} = −2 D`, `P = 5 − 2 = <span class="ans">+3 D</span>`, `f = ${fr(100, 3)} = <span class="ans">33.3 cm</span>. ${t('The pair acts as a convex lens.', 'ഇവ ഒരുമിച്ച് ഒരു കോൺവെക്സ് ലെൻസായി പ്രവർത്തിക്കുന്നു.')}`)}`)}

<h2>9. ${t('Lenses around you', 'നമുക്കു ചുറ്റുമുള്ള ലെൻസുകൾ')}</h2>
${ul(t('<b>Simple microscope (magnifying glass):</b> one convex lens with the object between F and O.', '<b>സിമ്പിൾ മൈക്രോസ്കോപ്പ് (ഭൂതക്കണ്ണാടി):</b> ഒരു കോൺവെക്സ് ലെൻസ്; വസ്തു F നും O യ്ക്കും ഇടയിൽ.'),
    t('<b>Compound microscope:</b> two convex lenses. The objective (short focal length) makes a real, bigger image of an object just beyond its F. The eyepiece magnifies that image again.', '<b>കോമ്പൗണ്ട് മൈക്രോസ്കോപ്പ്:</b> രണ്ട് കോൺവെക്സ് ലെൻസുകൾ. ഒബ്ജക്ടീവ് (കുറഞ്ഞ ഫോക്കസ് ദൂരം) അതിന്റെ F ന് തൊട്ടപ്പുറത്തുള്ള വസ്തുവിന്റെ യഥാർഥവും വലുതുമായ പ്രതിബിംബം ഉണ്ടാക്കുന്നു. ഐപീസ് അതിനെ വീണ്ടും വലുതാക്കുന്നു.'),
    t('<b>Refracting telescope:</b> the objective has a long focal length and is wide, so it gathers more light. It makes a real image of a far object near its F. The eyepiece magnifies it.', '<b>അപവർത്തന ടെലിസ്കോപ്പ്:</b> ഒബ്ജക്ടീവിന് ഫോക്കസ് ദൂരവും വലുപ്പവും കൂടുതലാണ്; അതിനാൽ കൂടുതൽ പ്രകാശം ശേഖരിക്കുന്നു. അകലെയുള്ള വസ്തുവിന്റെ യഥാർഥ പ്രതിബിംബം അതിന്റെ F ന് അടുത്ത് ഉണ്ടാകുന്നു. ഐപീസ് അതിനെ വലുതാക്കുന്നു.'),
    t('<b>Spectacles:</b> concave for short sight, convex for long sight.', '<b>കണ്ണട:</b> ഹ്രസ്വദൃഷ്ടിക്ക് കോൺകേവ്, ദീർഘദൃഷ്ടിക്ക് കോൺവെക്സ്.'))}
${box('warn', t('Mistakes that lose marks', 'മാർക്ക് നഷ്ടപ്പെടുത്തുന്ന തെറ്റുകൾ'), ul(t('Writing u as positive. Put the minus sign first, then start.', 'u പോസിറ്റീവ് ആയി എഴുതുന്നത്. ആദ്യം മൈനസ് ചിഹ്നം ഇടുക, പിന്നെ തുടങ്ങുക.'), t(`Stopping at ${fr(1, 'v')}. Turn it over to get v.`, `${fr(1, 'v')} ൽ നിർത്തുന്നത്. തിരിച്ചിട്ടാലേ v കിട്ടൂ.`), t('Using f in cm in P = 1/f. Change it to metres.', 'P = 1/f ൽ f cm ൽ എഴുതുന്നത്. മീറ്ററിലേക്ക് മാറ്റണം.'), t('Ray diagrams without arrows, or without F and O marked.', 'അമ്പടയാളമില്ലാതെയോ F, O അടയാളപ്പെടുത്താതെയോ രശ്മിചിത്രം വരയ്ക്കുന്നത്.'), t('Leaving out the unit: cm for distance, D for power. m has no unit.', 'യൂണിറ്റ് എഴുതാതിരിക്കുന്നത്: ദൂരത്തിന് cm, പവറിന് D. m ന് യൂണിറ്റില്ല.')))}

<h2>10. ${t('Exam questions with model answers', 'പരീക്ഷാ ചോദ്യങ്ങളും മാതൃകാ ഉത്തരങ്ങളും')}</h2>
<p>${t('Practice questions, not past paper questions. The orange numbers show one fair way to split the marks.', 'ഇവ പരിശീലന ചോദ്യങ്ങളാണ്, മുൻവർഷ ചോദ്യങ്ങളല്ല. ഓറഞ്ച് അക്കങ്ങൾ മാർക്ക് വിഭജനത്തിന്റെ ഒരു മാതൃകയാണ്.')}</p>
${qa(1, t('Which lens can form both real and virtual images?', 'യഥാർഥവും മിഥ്യയുമായ പ്രതിബിംബങ്ങൾ ഉണ്ടാക്കാൻ കഴിയുന്ന ലെൻസ് ഏത്?'), `<p>${t('Convex lens.', 'കോൺവെക്സ് ലെൻസ്.')}</p>`)}
${qa(1, t('The magnification of an image is −1. Where is the object?', 'ഒരു പ്രതിബിംബത്തിന്റെ ആവർധനം −1 ആണ്. വസ്തു എവിടെയാണ്?'), `<p>${t('At 2F of a convex lens.', 'കോൺവെക്സ് ലെൻസിന്റെ 2F ൽ.')}</p>`)}
${qa(2, t('Write two differences between a real image and a virtual image.', 'യഥാർഥ പ്രതിബിംബവും മിഥ്യാ പ്രതിബിംബവും തമ്മിലുള്ള രണ്ട് വ്യത്യാസങ്ങൾ എഴുതുക.'), ul(mk(1) + t('Rays really meet to form a real image. They only seem to meet for a virtual image.', 'യഥാർഥ പ്രതിബിംബത്തിൽ രശ്മികൾ യഥാർഥത്തിൽ കൂടിച്ചേരുന്നു. മിഥ്യാ പ്രതിബിംബത്തിൽ കൂടിച്ചേരുന്നതായി തോന്നുന്നു.'), mk(1) + t('A real image can be caught on a screen. A virtual image cannot.', 'യഥാർഥ പ്രതിബിംബം സ്ക്രീനിൽ പതിപ്പിക്കാം. മിഥ്യാ പ്രതിബിംബം പതിപ്പിക്കാനാവില്ല.')))}
${qa(2, t('You have two lenses. How can you tell which is convex without touching the surfaces?', 'നിങ്ങളുടെ കൈയിൽ രണ്ട് ലെൻസുകളുണ്ട്. പ്രതലത്തിൽ തൊടാതെ കോൺവെക്സ് ലെൻസ് എങ്ങനെ തിരിച്ചറിയാം?'), ul(mk(1) + t('Hold each lens close to printed letters and look through it.', 'ഓരോ ലെൻസും അച്ചടിച്ച അക്ഷരങ്ങളോട് അടുത്തു പിടിച്ച് അതിലൂടെ നോക്കുക.'), mk(1) + t('The one that makes the letters look bigger is convex. The one that makes them smaller is concave.', 'അക്ഷരങ്ങൾ വലുതായി കാണിക്കുന്നത് കോൺവെക്സ്. ചെറുതായി കാണിക്കുന്നത് കോൺകേവ്.')))}
${qa(3, t('An object 4 cm tall is 40 cm from a convex lens of focal length 20 cm. Find the position and height of the image.', '20 cm ഫോക്കസ് ദൂരമുള്ള കോൺവെക്സ് ലെൻസിൽ നിന്ന് 40 cm അകലെ 4 cm ഉയരമുള്ള വസ്തു വച്ചിരിക്കുന്നു. പ്രതിബിംബത്തിന്റെ സ്ഥാനവും ഉയരവും കണ്ടെത്തുക.'), ul(`${mk(1)}f = +20 cm, u = −40 cm; &nbsp; ${invEq}`, `${mk(1)}${fr(1, 'v')} = ${fr(1, 20)} − ${fr(1, 40)} = ${fr(1, 40)}, &nbsp; v = +40 cm`, `${mk(1)}m = ${fr(40, '−40')} = −1, &nbsp; h<sub>i</sub> = −1 × 4 = −4 cm`) + `<p>${t('The image is 40 cm away on the other side, real, inverted and 4 cm tall.', 'പ്രതിബിംബം മറുവശത്ത് 40 cm അകലെ; യഥാർഥം, തലകീഴായത്, ഉയരം 4 cm.')}</p>`)}
${qa(3, t('A convex lens is used as a magnifying glass. Draw the ray diagram and write two features of the image.', 'ഒരു കോൺവെക്സ് ലെൻസ് ഭൂതക്കണ്ണാടിയായി ഉപയോഗിക്കുന്നു. രശ്മിചിത്രം വരച്ച് പ്രതിബിംബത്തിന്റെ രണ്ട് സവിശേഷതകൾ എഴുതുക.'), `<p>${mk(2)}${t('Object between F and O, two rays with arrows, dashed lines back to the image:', 'വസ്തു F നും O യ്ക്കും ഇടയിൽ, അമ്പടയാളമുള്ള രണ്ട് രശ്മികൾ, പിന്നിലേക്ക് കുത്തുവരകൾ:')}</p>${rays({ ...cases[4][1], alt: cases[4][0] })}<p>${mk(1)}${t('Virtual and upright; bigger than the object.', 'മിഥ്യയും നിവർന്നതും; വസ്തുവിനേക്കാൾ വലുത്.')}</p>`)}
${qa(5, t('A convex lens gives an image on a screen 60 cm from the lens. The image is 3 times as big as the object. (a) What is the sign of m, and why? (b) Find the object distance. (c) Find the focal length. (d) Find the power.', 'ഒരു കോൺവെക്സ് ലെൻസ് 60 cm അകലെയുള്ള സ്ക്രീനിൽ പ്രതിബിംബം ഉണ്ടാക്കുന്നു. പ്രതിബിംബം വസ്തുവിന്റെ 3 മടങ്ങ് വലുതാണ്. (a) m ന്റെ ചിഹ്നം എന്ത്? എന്തുകൊണ്ട്? (b) വസ്തുവിലേക്കുള്ള ദൂരം കണ്ടെത്തുക. (c) ഫോക്കസ് ദൂരം കണ്ടെത്തുക. (d) പവർ കണ്ടെത്തുക.'), ul(`${mk(1)}(a) ${t('Negative. The image is on a screen, so it is real and inverted: m&nbsp;=&nbsp;−3.', 'നെഗറ്റീവ്. സ്ക്രീനിൽ പതിയുന്നതിനാൽ പ്രതിബിംബം യഥാർഥവും തലകീഴായതുമാണ്: m&nbsp;=&nbsp;−3.')}`, `${mk(1)}(b) m = ${fr('v', 'u')}, &nbsp; −3 = ${fr(60, 'u')}, &nbsp; u = −20 cm`, `${mk(2)}(c) ${fr(1, 'f')} = ${fr(1, 60)} − ${fr(1, '−20')} = ${fr('1 + 3', 60)} = ${fr(1, 15)}, &nbsp; f = +15 cm`, `${mk(1)}(d) P = ${fr(100, 15)} = +6.67 D`))}

<h2>11. ${t('Try it yourself', 'സ്വയം ചെയ്തുനോക്കൂ')}</h2>
<ol class="steps">${[
      t('Convex lens, f = 12 cm, object at 36 cm. Find v and m.', 'കോൺവെക്സ് ലെൻസ്, f = 12 cm, വസ്തു 36 cm അകലെ. v, m കണ്ടെത്തുക.'),
      t('Convex lens, f = 20 cm, object at 10 cm. Find v and m. Is the image real?', 'കോൺവെക്സ് ലെൻസ്, f = 20 cm, വസ്തു 10 cm അകലെ. v, m കണ്ടെത്തുക. പ്രതിബിംബം യഥാർഥമാണോ?'),
      t('Concave lens, f = 20 cm, object at 20 cm. Find v and m.', 'കോൺകേവ് ലെൻസ്, f = 20 cm, വസ്തു 20 cm അകലെ. v, m കണ്ടെത്തുക.'),
      t('Find the power of a convex lens of focal length 50 cm.', '50 cm ഫോക്കസ് ദൂരമുള്ള കോൺവെക്സ് ലെൻസിന്റെ പവർ കണ്ടെത്തുക.'),
      t('Lenses of +6 D and −2 D are in contact. Find the power and focal length of the pair.', '+6 D, −2 D ലെൻസുകൾ ചേർത്തുവച്ചിരിക്കുന്നു. ആകെ പവറും ഫോക്കസ് ദൂരവും കണ്ടെത്തുക.'),
      t('A convex lens has f = 10 cm. Where must the object be to get a real image of the same size?', 'ഒരു കോൺവെക്സ് ലെൻസിന്റെ f = 10 cm. അതേ വലുപ്പമുള്ള യഥാർഥ പ്രതിബിംബം കിട്ടാൻ വസ്തു എവിടെ വയ്ക്കണം?'),
    ].map((q) => `<li>${q}</li>`).join('')}</ol>
${box('key', t('Answers', 'ഉത്തരങ്ങൾ'), `<ol>${['v = +18 cm, m = −0.5', 'v = −20 cm, m = +2. ' + t('No, it is virtual.', 'അല്ല, മിഥ്യയാണ്.'), 'v = −10 cm, m = +0.5', '+2 D', '+4 D, 25 cm', t('20 cm from the lens (at 2F)', 'ലെൻസിൽ നിന്ന് 20 cm അകലെ (2F ൽ)')].map((x) => `<li>${x}</li>`).join('')}</ol>`)}

<h2>12. ${t('One-minute revision', 'ഒരു മിനിറ്റ് റിവിഷൻ')}</h2>
${ul(t('Convex converges, concave diverges.', 'കോൺവെക്സ് സംവ്രജിപ്പിക്കുന്നു, കോൺകേവ് വിവ്രജിപ്പിക്കുന്നു.'), `${lensEq} &nbsp;&nbsp; m = ${fr('v', 'u')} &nbsp;&nbsp; P = ${fr(1, 'f')}`, t('u is −. f is + for convex, − for concave.', 'u എപ്പോഴും −. f കോൺവെക്സിന് +, കോൺകേവിന് −.'), t('Real: v +, m −, inverted. Virtual: v −, m +, upright.', 'യഥാർഥം: v +, m −, തലകീഴായത്. മിഥ്യ: v −, m +, നിവർന്നത്.'), t('Only an object between F and O gives a virtual image in a convex lens.', 'കോൺവെക്സ് ലെൻസിൽ വസ്തു F നും O യ്ക്കും ഇടയിലാകുമ്പോൾ മാത്രമാണ് മിഥ്യാ പ്രതിബിംബം.'), t('A concave lens always gives a virtual, upright, smaller image.', 'കോൺകേവ് ലെൻസിന്റെ പ്രതിബിംബം എപ്പോഴും മിഥ്യ, നിവർന്നത്, ചെറുത്.'))}
${FINAL ? '' : `<section class="page"><h2>${t('For the teacher', 'അധ്യാപകർക്ക്')}</h2><p>${t('This chapter was written by AI and has not been checked by a teacher. The answers to the sums were checked by a program. Please check the rest:', 'ഈ അധ്യായം AI എഴുതിയതാണ്; അധ്യാപകർ ഇതുവരെ പരിശോധിച്ചിട്ടില്ല. കണക്കുകളുടെ ഉത്തരങ്ങൾ പ്രോഗ്രാം ഉപയോഗിച്ച് പരിശോധിച്ചതാണ്. ബാക്കി ദയവായി പരിശോധിക്കുക:')}</p>
<ul class="check">${[t('It covers everything in the current SCERT Lenses chapter, and nothing outside it', 'നിലവിലെ SCERT പാഠപുസ്തകത്തിലെ ലെൻസുകൾ എന്ന അധ്യായം മുഴുവനായി ഉൾപ്പെടുന്നു; അധികമായി ഒന്നുമില്ല'), t('Definitions and terms match the textbook', 'നിർവചനങ്ങളും പദങ്ങളും പാഠപുസ്തകവുമായി യോജിക്കുന്നു'), t('Ray diagrams are how you want students to draw them', 'രശ്മിചിത്രങ്ങൾ വിദ്യാർഥികൾ വരയ്ക്കേണ്ട രീതിയിലാണ്'), t('The sign convention matches the textbook', 'ചിഹ്നരീതി പാഠപുസ്തകത്തിലേതു തന്നെയാണ്'), t('Questions and marks suit the SSLC exam', 'ചോദ്യങ്ങളും മാർക്കും SSLC പരീക്ഷയ്ക്ക് യോജിക്കുന്നു'), t('The language is easy for a Class 10 student', 'ഭാഷ പത്താം ക്ലാസ് വിദ്യാർഥിക്ക് എളുപ്പമാണ്')].map((x) => `<li>${x}</li>`).join('')}</ul>
<p>${t('Corrections (page and change):', 'തിരുത്തലുകൾ (പേജും മാറ്റവും):')}</p><p style="line-height:2.6;color:#94A3B8">${('_'.repeat(48) + '<br>').repeat(5)}</p><p>${t('Name, school and date:', 'പേര്, സ്കൂൾ, തീയതി:')}</p></section>`}
</body></html>`;
  return html;
}

for (const lang of ['en', 'ml']) {
  const name = `lenses-${lang}${FINAL ? '' : '-draft'}`, tmp = path.join(__dirname, name + '.html');
  fs.writeFileSync(tmp, chapter(lang));
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${path.join(__dirname, name + '.pdf')}`, 'file:///' + tmp.replace(/\\/g, '/')], { stdio: 'ignore' });
  fs.unlinkSync(tmp);
  console.log('wrote', name + '.pdf');
}
