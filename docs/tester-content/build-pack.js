// Builds notes.md and questions.csv for a pack:
//   node docs/tester-content/build-pack.js <pack folder>
// The pack's data.js exports { title, intro, chapters: [{ subject, topic, topicMl, en: [..], ml: [..], questions }] }.
// Question: [stem_en, stem_ml, options_en, options_ml or 0, 'E'|'M'|'H', explanation_en, explanation_ml].
// The FIRST option is the correct one; this script moves it to a rotating position.
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, process.argv[2]);
const pack = require(path.join(dir, 'data.js'));
const LEVEL = { E: 'EASY', M: 'MEDIUM', H: 'HARD' };
const POSITIONS = [1, 3, 0, 2, 3, 0, 2, 1, 2, 0, 1, 3];
const header = ['stem_en', 'stem_ml', 'option_a_en', 'option_b_en', 'option_c_en', 'option_d_en',
  'option_a_ml', 'option_b_ml', 'option_c_ml', 'option_d_ml', 'correct', 'difficulty',
  'subject', 'topic', 'explanation_en', 'explanation_ml', 'source', 'tags'];
const cell = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const place = (list, at) => {
  const rest = list.slice(1);
  rest.splice(at, 0, list[0]);
  return rest;
};

const rows = [header];
const notes = [`# ${pack.title}`, '', pack.intro, ''];
let n = 0;
pack.chapters.forEach((c, i) => {
  notes.push('---', '', `## ${i + 1}. ${c.subject} → ${c.topic}`, '',
    `**Title:** ${c.topic}: notes · ${c.topicMl}: കുറിപ്പുകൾ`, '',
    '### English', ...c.en.map((l) => `- ${l}`), '',
    '### മലയാളം', ...c.ml.map((l) => `- ${l}`), '');
  for (const [stemEn, stemMl, en, ml, level, exEn, exMl] of c.questions) {
    if (en.length !== 4 || new Set(en).size !== 4) throw new Error(`4 different options needed: ${stemEn}`);
    const at = POSITIONS[n++ % POSITIONS.length];
    rows.push([stemEn, stemMl, ...place(en, at), ...(ml ? place(ml, at) : ['', '', '', '']),
      'ABCD'[at], LEVEL[level], c.subject, c.topic, exEn, exMl, 'Sargow practice set', 'tester-wave-1']);
  }
});
fs.writeFileSync(path.join(dir, 'questions.csv'), rows.map((r) => r.map(cell).join(',')).join('\n') + '\n', 'utf8');
fs.writeFileSync(path.join(dir, 'notes.md'), notes.join('\n'), 'utf8');
console.log(`${process.argv[2]}: ${pack.chapters.length} chapters, ${n} questions`);
