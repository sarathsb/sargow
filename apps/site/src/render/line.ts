/**
 * The one line. It writes അ in the hero, leaves by the right edge, and comes back in at the left of
 * the next drawing, the way handwriting moves down a page. Every drawing starts and ends on the same
 * baseline, so neighbours join up at any width.
 *
 * Cells are 300 x 200 with the baseline at y=160. `pathLength="1"` lets CSS and GSAP draw any of them
 * by moving one dash from 1 to 0.
 */

/** അ in the order a hand writes it: one stroke with small retraces. */
export const firstLetter = 'M50 252C32 215 21 180 21 130V100C21 45 60 14 130 14C205 14 243 42 243 86C243 122 218 138 170 138C220 138 246 160 246 195C246 234 221 254 180 254C137 254 116 230 116 186V100C116 45 150 14 218 14C288 14 324 45 324 100V252V100C324 45 356 14 418 14C486 14 520 45 520 105V195C520 235 498 254 462 254C424 254 405 235 405 196V158C405 119 425 98 460 98C494 98 514 112 520 142';
const leaving = 'M520 190C520 232 538 252 580 252H3600';

export type Motif = 'boat' | 'numbers' | 'leaf' | 'curve' | 'ring' | 'pulse' | 'bubbles' | 'speech' | 'house' | 'tick' | 'star';
export const motifs: Record<Motif, { line: string; extra?: string; fill?: string }> = {
  boat: { line: 'M0 160H78L50 122H150V42L206 122H250L222 160H78H300' },
  numbers: { line: 'M0 160H52V62L32 82L52 62V160H106L146 112C166 86 156 60 134 60C117 60 108 70 107 85C108 70 117 60 134 60C156 60 166 86 146 112L106 160H222C256 158 258 112 220 108C250 103 247 60 218 60C201 60 192 68 188 80C192 68 201 60 218 60C247 60 250 103 220 108C258 112 256 158 222 160H300' },
  leaf: { line: 'M0 160H150V112C92 100 92 46 150 18C208 46 208 100 150 112V50V160H300' },
  curve: { line: 'M0 160H40C104 160 116 26 150 26C184 26 196 160 260 160H300', extra: 'M150 26V160' },
  ring: { line: 'M0 160H150L92 127V60L150 26L208 60V127L150 160H300', extra: 'M106 119V68M150 43L194 68M194 119L150 144' },
  pulse: { line: 'M0 160H88L104 138L120 160H132L150 24L170 190L184 160H200C210 138 222 138 232 160H300' },
  bubbles: { line: 'M0 160H52a25 25 0 1 1 .1 0H117a25 25 0 1 1 .1 0H183a25 25 0 1 1 .1 0H248a25 25 0 1 1 .1 0H300', fill: 'M183 110a25 25 0 1 1-.1 0z' },
  speech: { line: 'M0 160H112L128 126H88Q70 126 70 108V54Q70 36 88 36H212Q230 36 230 54V108Q230 126 212 126H150L112 160H300', extra: 'M100 66H200M100 92H164' },
  house: { line: 'M0 160H92V94H70L150 28L230 94H208V160H300', extra: 'M134 160V116H166V160' },
  tick: { line: 'M0 160H132L84 108L132 160L224 34L132 160H300' },
  star: { line: 'M0 160H150V148L139 99L90 88L139 77L150 28L161 77L210 88L161 99L150 148V160H300' },
};

const stroke = (d: string, cls = 'draw', extra = '') => `<path class="${cls}" pathLength="1" d="${d}"${extra}/>`;

function drawing(name: Motif, extra = '') {
  const { line, extra: detail, fill } = motifs[name];
  return `${stroke(line, 'draw', extra)}${detail ? stroke(detail, 'draw detail', extra) : ''}${fill ? `<path class="ink" d="${fill}"${extra}/>` : ''}`;
}

export const cell = (name: Motif) => `<svg class="cell-art" viewBox="0 0 300 200" aria-hidden="true">${drawing(name)}</svg>`;

/** A full-width row: the line comes in at the left edge, makes one drawing, and goes out at the right. */
export function strip(name: Motif, cls = '') {
  const move = ' transform="translate(1050 20)"';
  return `<svg class="strip ${cls}" viewBox="0 0 2400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${stroke('M0 180H1050')}${drawing(name, move)}${stroke('M1350 180H2400')}</svg>`;
}

/** The last drawing: the line becomes the logo, two learners rising from a book under a star. */
export const logoStrip = `<svg class="strip logo-strip" viewBox="0 0 2400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
${stroke('M0 240H1010C1080 196 1150 204 1200 250C1250 204 1320 196 1390 240H2400')}
${stroke('M1186 226C1180 186 1168 158 1140 146C1106 138 1082 118 1062 88', 'draw learner')}${stroke('M1214 226C1220 186 1232 158 1260 146C1294 138 1318 118 1338 88', 'draw learner')}
<circle class="ink" cx="1150" cy="112" r="15"/><circle class="ink" cx="1250" cy="112" r="15"/><path class="ink big-star" d="M1200 14l9.500 29.500 29.500 9.500-29.500 9.500-9.500 29.500-9.500-29.500-29.500-9.500 29.500-9.500z"/></svg>`;

export const letter = `<svg class="letter" viewBox="0 0 541 268" role="img" aria-label="അ"><path class="draw write" pathLength="1" d="${firstLetter}"/><path class="draw leave" pathLength="1" d="${leaving}"/></svg>`;

/** Behind the phones: the same line, passing under and over them. */
export const weave = `<svg class="weave" viewBox="0 0 1600 520" preserveAspectRatio="none" aria-hidden="true">${stroke('M0 420C160 420 180 90 360 90S560 440 760 440 960 110 1160 110 1400 330 1600 330')}</svg>`;

export function weekLine(values: number[]) {
  const points = values.map((value, index) => [20 + index * 60, 92 - value * 78]);
  return `<svg class="week" viewBox="0 0 400 100" aria-hidden="true">${stroke(`M${points.map((point) => point.map((n) => Math.round(n)).join(' ')).join('L')}`)}${points.map(([x, y]) => `<circle class="ink" cx="${x}" cy="${Math.round(y)}" r="5"/>`).join('')}</svg>`;
}
