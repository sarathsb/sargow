// Loads the tester content through the admin API and publishes it.
//   node docs/tester-content/load.js --api https://<server>/api/v1
// Asks for your admin email and password (or SARGOW_EMAIL / SARGOW_PASSWORD).
// Safe to run again: what already exists is kept, only missing things are added.
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const PACKS = {
  'psc-ldc': {
    subjects: {
      'General Knowledge': 'പൊതുവിജ്ഞാനം',
      English: 'ഇംഗ്ലീഷ്',
      Malayalam: 'മലയാളം',
      'Simple Arithmetic and Mental Ability': 'ലഘുഗണിതവും മാനസികശേഷിയും',
      'General Science': 'പൊതു ശാസ്ത്രം',
      Geography: 'ഭൂമിശാസ്ത്രം',
    },
  },
  'sslc-physics': { subjects: { Physics: 'ഭൗതികശാസ്ത്രം' } },
  'sslc-chemistry': { subjects: { Chemistry: 'രസതന്ത്രം' } },
  'sslc-biology': { subjects: { Biology: 'ജീവശാസ്ത്രം' } },
  'sslc-maths': { subjects: { Mathematics: 'ഗണിതം' } },
  'sslc-social-science': { subjects: { 'Social Science': 'സാമൂഹ്യശാസ്ത്രം' } },
};

const SSLC = ['sslc-physics', 'sslc-chemistry', 'sslc-biology', 'sslc-maths', 'sslc-social-science'];
const TARGETS = [
  { code: 'PSC_LDC', packs: ['psc-ldc'], mocks: { count: 2, perChapter: 5, minutes: 45, negativeMark: 0.33 } },
  {
    code: 'KER-SCERT-10-EN', packs: SSLC, mocks: { count: 2, perChapter: 1, minutes: 30 },
    create: { slug: 'ker-scert-10-en', level: 'HS', name: { en: 'Class 10 (English medium)', ml: 'പത്താം ക്ലാസ് (ഇംഗ്ലീഷ് മീഡിയം)' } },
  },
  {
    code: 'KER-SCERT-10-ML', packs: SSLC, mocks: { count: 2, perChapter: 1, minutes: 30 },
    create: { slug: 'ker-scert-10-ml', level: 'HS', name: { en: 'Class 10 (Malayalam medium)', ml: 'പത്താം ക്ലാസ് (മലയാളം മീഡിയം)' } },
  },
];

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const norm = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') cell += text[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [header, ...data] = rows;
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

/** The app shows notes as plain text, so Markdown marks are turned into plain ones. */
function plainText(markdown) {
  return markdown
    .split('\n')
    .filter((line) => !/^\|[\s:|-]+\|$/.test(line.trim()))
    .map((line) => {
      const table = line.trim().match(/^\|(.*)\|$/);
      if (table) return `• ${table[1].split('|').map((c) => c.trim()).join(': ')}`;
      return line.replace(/^(\s*)- /, '$1• ');
    })
    .join('\n')
    .replace(/\*\*/g, '')
    .trim();
}

/** Chapters of a pack, in order: names, note text and its question rows. */
function readPack(name) {
  const dir = path.join(__dirname, name);
  const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').replace(/^﻿/, '');
  const rows = parseCsv(read('questions.csv'));
  const chapters = [];
  for (const row of rows) {
    let chapter = chapters.find((c) => c.topic === row.topic && c.subject === row.subject);
    if (!chapter) chapters.push((chapter = { subject: row.subject, topic: row.topic, rows: [] }));
    chapter.rows.push(row);
  }
  const sections = read('notes.md').split(/^## /m).slice(1);
  if (sections.length !== chapters.length) throw new Error(`${name}: ${sections.length} notes for ${chapters.length} chapters`);
  chapters.forEach((chapter, i) => {
    const section = sections[i].replace(/^---$/gm, '');
    const heading = section.split('\n')[0];
    if (!heading.endsWith(chapter.topic)) throw new Error(`${name}: note "${heading}" does not match "${chapter.topic}"`);
    const title = section.match(/^\*\*Title:\*\* (.+)$/m)[1];
    chapter.topicMl = (title.includes('·') ? title.split('·')[1] : title).split(':')[0].trim();
    const [, en, ml] = section.match(/### English\n([\s\S]*?)### മലയാളം\n([\s\S]*)/);
    chapter.note = { en: plainText(en), ml: plainText(ml) };
  });
  return chapters;
}

/** Question lists for the mock tests: a few from every chapter, none used twice. */
const mockSets = (chapters, { count, perChapter }) =>
  Array.from({ length: count }, (_, m) => chapters.flatMap((c) => c.slice(m * perChapter, (m + 1) * perChapter)));

function client(api, email, password) {
  let token;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function call(method, route, body, attempt = 1) {
    if (!token && route !== '/auth/login') await login();
    let res;
    try {
      res = await fetch(api + route, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      // Only reads are repeated: a write may have reached the server. Run the script again instead.
      if (method !== 'GET' || attempt > 4) throw new Error(`${method} ${route}: ${e.message}`);
      await sleep(5000 * attempt);
      return call(method, route, body, attempt + 1);
    }
    // The server allows a limited number of requests a minute; a refused one did nothing.
    if (res.status === 429 && attempt <= 8) {
      console.log('  (server asked to slow down; waiting 20 s)');
      await sleep(20_000);
      return call(method, route, body, attempt + 1);
    }
    if (res.status === 401 && route !== '/auth/login' && attempt <= 2) {
      token = undefined;
      return call(method, route, body, attempt + 1);
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${route} → ${res.status} ${JSON.stringify(json.message ?? json.error ?? json)}`);
    return json.data;
  }
  async function login() {
    const data = await call('POST', '/auth/login', { email, password });
    if (!data?.accessToken) throw new Error('Sign-in did not return a token');
    token = data.accessToken;
  }
  return { call, login };
}

async function ensureExam(api, target) {
  const exams = await api.call('GET', '/admin/taxonomy/exams');
  const found = exams.find((e) => e.code === target.code);
  if (found) return found;
  if (!target.create) throw new Error(`Exam ${target.code} is not on this server. Seed it first (infra/DEPLOY.md).`);
  console.log(`  + class ${target.create.name.en}`);
  return api.call('POST', '/admin/taxonomy/exams', { ...target.create, code: target.code });
}

/** Finds a subject or chapter by its English name, or creates it (still hidden). */
async function ensureNode(api, kind, parent, name, sortOrder) {
  const [param, id] = Object.entries(parent)[0];
  const list = await api.call('GET', `/admin/taxonomy/${kind}?${param}=${id}`);
  const found = list.find((n) => norm(n.name?.en) === norm(name.en));
  if (found) return found;
  console.log(`  + ${kind.slice(0, -1)} ${name.en}`);
  const last = list.reduce((max, n) => Math.max(max, n.sortOrder ?? 0), 0);
  return api.call('POST', `/admin/taxonomy/${kind}`, { ...parent, slug: slugify(name.en), name, sortOrder: last + sortOrder });
}

const publishNode = async (api, kind, node) => {
  if (node.status !== 'PUBLISHED') await api.call('PATCH', `/admin/taxonomy/${kind}/${node.id}`, { status: 'PUBLISHED' });
};

async function ensureNote(api, ids, slug, chapter) {
  const list = await api.call('GET', `/admin/study-materials?limit=100&search=${slug}`);
  let note = list.items.find((m) => m.slug === slug);
  if (!note) {
    note = await api.call('POST', '/admin/study-materials', {
      ...ids,
      slug,
      title: { en: `${chapter.topic}: notes`, ml: `${chapter.topicMl}: കുറിപ്പുകൾ` },
      kind: 'NOTE',
      materialType: 'TEXT',
      isPremium: false,
      body: chapter.note,
    });
  }
  if (note.status !== 'PUBLISHED') await api.call('POST', `/admin/study-materials/${note.id}/publish`);
}

async function allQuestions(api, examId) {
  const out = [];
  for (let page = 1; ; page++) {
    const data = await api.call('GET', `/admin/questions?examId=${examId}&limit=100&page=${page}`);
    out.push(...data.items);
    if (page >= data.meta.totalPages) return out;
  }
}

/** Imports the rows this exam doesn't have yet, publishes them, and returns each row's question id. */
async function ensureQuestions(api, examId, rows) {
  const byStem = async () => new Map((await allQuestions(api, examId)).map((q) => [norm(q.stem.en), q]));
  let bank = await byStem();
  const missing = rows.filter((r) => !bank.has(norm(r.stem_en)));
  if (missing.length) {
    // The same question is wanted in both mediums, so duplicates elsewhere in the bank are allowed.
    // 50 rows at a time: the server refuses request bodies over 100 KB.
    let created = 0;
    for (let i = 0; i < missing.length; i += 50) {
      const batch = missing.slice(i, i + 50).map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '')));
      const send = (dryRun) => api.call('POST', '/admin/questions/import', { examId, dryRun, skipDuplicates: false, rows: batch });
      const check = await send(true);
      if (check.errors.length) throw new Error(`Import refused: ${JSON.stringify(check.errors.slice(0, 3))}`);
      created += (await send(false)).created;
    }
    console.log(`  + ${created} questions`);
    bank = await byStem();
  }
  const mine = rows.map((r) => bank.get(norm(r.stem_en)));
  const waiting = mine.filter((q) => !['PUBLISHED', 'RETIRED'].includes(q.status)).map((q) => q.id);
  for (let i = 0; i < waiting.length; i += 100) {
    const result = await api.call('POST', '/admin/questions/bulk-publish', { ids: waiting.slice(i, i + 100) });
    console.log(`  published ${result.published} questions`);
    if (result.failed.length) throw new Error(`Not published: ${JSON.stringify(result.failed.slice(0, 3))}`);
  }
  // A question someone retired in the panel stays out of quizzes.
  return new Map(rows.map((r, i) => [r.stem_en, mine[i].status === 'RETIRED' ? null : mine[i].id]));
}

/** A quiz or mock test: created, filled and walked to Published. One that is already live is left alone. */
async function ensureTest(api, kind, slug, settings, questionIds) {
  const list = await api.call('GET', `/admin/content/${kind}?limit=100&search=${slug}`);
  let test = list.items.find((t) => t.slug === slug);
  if (test?.status === 'PUBLISHED' || test?.status === 'ARCHIVED') return;
  if (!test) test = await api.call('POST', `/admin/assessments/${kind}`, { ...settings, slug, isPremium: false });
  let status = test.status;
  if (status === 'DRAFT') {
    await api.call('PUT', `/admin/assessments/${kind}/${test.id}/items`, {
      sections: [{ title: { en: 'Questions', ml: 'ചോദ്യങ്ങൾ' }, questions: questionIds.map((questionId) => ({ questionId, marks: 1 })) }],
    });
  }
  const steps = { DRAFT: ['submit', 'approve', 'publish'], REVIEW: ['approve', 'publish'], APPROVED: ['publish'] };
  for (const action of steps[status]) await api.call('POST', `/admin/content/${kind}/${test.id}/transition`, { action });
  console.log(`  + ${kind === 'mocks' ? 'mock test' : 'quiz'} ${settings.title.en}`);
}

async function loadTarget(api, target) {
  console.log(`\n${target.code}`);
  const exam = await ensureExam(api, target);
  const slugBase = `tester-${slugify(target.code)}`;
  const chapters = [];
  for (const pack of target.packs) {
    for (const chapter of readPack(pack)) chapters.push({ ...chapter, subjectMl: PACKS[pack].subjects[chapter.subject] });
  }

  // 1. Subjects and chapters, still hidden unless they were already live.
  for (const [i, c] of chapters.entries()) {
    c.subjectNode = await ensureNode(api, 'subjects', { examId: exam.id }, { en: c.subject, ml: c.subjectMl }, i + 1);
    c.topicNode = await ensureNode(api, 'topics', { subjectId: c.subjectNode.id }, { en: c.topic, ml: c.topicMl }, i + 1);
  }

  // 2. Questions, then each chapter's note and quiz; a chapter is shown only when both are ready.
  // The CSV must use the server's spelling of subject and chapter names.
  const rows = chapters.flatMap((c) => c.rows.map((r) => ({ ...r, subject: c.subjectNode.name.en, topic: c.topicNode.name.en })));
  const ids = await ensureQuestions(api, exam.id, rows);
  const usable = (c) => c.rows.map((r) => ids.get(r.stem_en)).filter(Boolean);
  for (const c of chapters) {
    const where = { examId: exam.id, subjectId: c.subjectNode.id, topicId: c.topicNode.id };
    const slug = `${slugBase}-${slugify(c.topic)}`;
    await ensureNote(api, where, `${slug}-notes`, c);
    await ensureTest(api, 'quizzes', `${slug}-quiz`, {
      ...where,
      title: { en: `${c.topic}: practice quiz`, ml: `${c.topicMl}: പരിശീലന ക്വിസ്` },
      quizType: 'TOPIC',
      durationSec: 600,
    }, usable(c));
    await publishNode(api, 'topics', c.topicNode);
    await publishNode(api, 'subjects', c.subjectNode);
  }

  // 3. Mock tests.
  const { minutes, negativeMark } = target.mocks;
  for (const [m, questionIds] of mockSets(chapters.map(usable), target.mocks).entries()) {
    await ensureTest(api, 'mocks', `${slugBase}-mock-${m + 1}`, {
      examId: exam.id,
      title: { en: `Practice mock test ${m + 1}`, ml: `പരിശീലന മോക്ക് ടെസ്റ്റ് ${m + 1}` },
      durationSec: minutes * 60,
      ...(negativeMark ? { negativeMark } : {}),
    }, questionIds);
  }
  await publishNode(api, 'exams', exam);
}

function ask(question, hidden) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
    // Nothing typed into a password prompt is shown.
    if (hidden) rl._writeToOutput = () => {};
  });
}

async function main() {
  const at = process.argv.indexOf('--api');
  const url = at > 0 ? process.argv[at + 1]?.replace(/\/+$/, '') : undefined;
  if (!url) throw new Error('Say which server: --api https://<server>/api/v1');
  const local = /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url);
  if (!local && !url.startsWith('https://')) throw new Error('Use https for a server that is not on this computer.');
  const total = TARGETS.reduce((n, t) => n + t.packs.reduce((m, p) => m + readPack(p).length, 0), 0);
  console.log(`Server: ${url}\nAdds and PUBLISHES: ${total} chapters with notes and quizzes, ${total * 10} questions, ${TARGETS.reduce((n, t) => n + t.mocks.count, 0)} mock tests.`);
  console.log('The content is AI-written and not checked by a teacher.\n');
  const email = process.env.SARGOW_EMAIL || (await ask('Admin email: '));
  const password = process.env.SARGOW_PASSWORD || (await ask('Admin password: ', true));
  if (!local && (await ask('Type yes to publish on this server: ')) !== 'yes') return console.log('Nothing changed.');
  const api = client(url, email, password);
  await api.login();
  for (const target of TARGETS) await loadTarget(api, target);
  console.log('\nDone.');
}

module.exports = { PACKS, TARGETS, readPack, plainText, slugify, mockSets, client, ask };

if (require.main === module) {
  main().catch((e) => {
    console.error(`\nStopped: ${e.message}\nFix the problem and run the same command again; finished items are skipped.`);
    process.exitCode = 1;
  });
}
