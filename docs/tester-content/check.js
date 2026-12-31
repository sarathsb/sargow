// Compares the questions on a server with the packs: text, options, answer key, explanation. Changes nothing.
//   node docs/tester-content/check.js --api https://<server>/api/v1
const { TARGETS, readPack, client, ask } = require('./load.js');

const same = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();

async function main() {
  const url = process.argv[process.argv.indexOf('--api') + 1]?.replace(/\/+$/, '');
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url ?? '')) throw new Error('Say which server: --api https://<server>/api/v1');
  const email = process.env.SARGOW_EMAIL || (await ask('Admin email: '));
  const password = process.env.SARGOW_PASSWORD || (await ask('Admin password: ', true));
  const api = client(url, email, password);
  await api.login();
  const exams = await api.call('GET', '/admin/taxonomy/exams');
  let wrong = 0;
  for (const target of TARGETS) {
    const exam = exams.find((e) => e.code === target.code);
    if (!exam) throw new Error(`${target.code} is not on this server`);
    const live = [];
    for (let page = 1, pages = 1; page <= pages; page++) {
      const data = await api.call('GET', `/admin/questions?examId=${exam.id}&limit=100&page=${page}`);
      live.push(...data.items);
      pages = data.meta.totalPages;
    }
    const byStem = new Map(live.map((q) => [q.stem.en.trim(), q]));
    const rows = target.packs.flatMap(readPack).flatMap((c) => c.rows);
    let good = 0;
    for (const row of rows) {
      const q = byStem.get(row.stem_en.trim());
      const problems = [];
      if (!q) problems.push('not on the server');
      else {
        if (q.status !== 'PUBLISHED') problems.push(`status ${q.status}`);
        if (row.stem_ml && !same(q.stem.ml, row.stem_ml)) problems.push('Malayalam question');
        for (const lang of ['en', 'ml']) {
          if (row[`explanation_${lang}`] && !same(q.explanation?.[lang], row[`explanation_${lang}`])) problems.push(`explanation (${lang})`);
        }
        if (q.options.length !== 4) problems.push(`${q.options.length} options`);
        for (const o of q.options) {
          for (const lang of ['en', 'ml']) {
            const want = row[`option_${o.key.toLowerCase()}_${lang}`];
            if (want && !same(o.text[lang], want)) problems.push(`option ${o.key} (${lang})`);
          }
        }
        const key = q.options.filter((o) => o.isCorrect).map((o) => o.key).join('');
        if (key !== row.correct) problems.push(`ANSWER KEY is ${key || 'missing'}, should be ${row.correct}`);
      }
      if (problems.length) console.log(`  x ${row.topic}: ${row.stem_en}\n      ${problems.join(', ')}`);
      else good++;
    }
    wrong += rows.length - good;
    console.log(`${target.code}: ${good} of ${rows.length} questions match`);
  }
  console.log(wrong ? `\n${wrong} questions differ.` : '\nAll questions match the packs.');
  if (wrong) process.exitCode = 1;
}

main().catch((e) => {
  console.error(`Stopped: ${e.message}`);
  process.exitCode = 1;
});
