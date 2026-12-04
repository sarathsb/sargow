// Run: node --test docs/tester-content/load.test.js
const test = require('node:test');
const assert = require('node:assert');
const { readPack, plainText, slugify, mockSets, PACKS, TARGETS } = require('./load.js');

test('every pack has one note per chapter and ten questions each', () => {
  for (const name of Object.keys(PACKS)) {
    const chapters = readPack(name);
    assert.ok(chapters.length >= 5, name);
    for (const c of chapters) {
      assert.strictEqual(c.rows.length, 10, `${name}: ${c.topic}`);
      assert.ok(c.note.en.length > 50, `${name}: ${c.topic} English note`);
      assert.match(c.note.ml, /[ഀ-ൿ]/, `${name}: ${c.topic} Malayalam note`);
      assert.match(c.topicMl, /^[^:·*|]+$/, `${name}: ${c.topic} Malayalam name`);
      assert.ok(PACKS[name].subjects[c.subject], `${name}: no Malayalam name for ${c.subject}`);
    }
  }
});

test('targets load 35 chapters once and SSLC into both mediums', () => {
  const codes = TARGETS.map((t) => t.code);
  assert.deepStrictEqual(codes, ['PSC_LDC', 'KER-SCERT-10-EN', 'KER-SCERT-10-ML']);
  const count = (t) => t.packs.reduce((n, p) => n + readPack(p).length, 0);
  assert.deepStrictEqual(TARGETS.map(count), [10, 25, 25]);
});

test('mock tests are 50 questions for LDC and 25 for Class 10, with none repeated', () => {
  for (const target of TARGETS) {
    const chapters = target.packs.flatMap((p) => readPack(p)).map((c) => c.rows.map((r) => `${c.topic}|${r.stem_en}`));
    const sets = mockSets(chapters, target.mocks);
    const size = target.code === 'PSC_LDC' ? 50 : 25;
    assert.deepStrictEqual(sets.map((s) => s.length), [size, size], target.code);
    assert.strictEqual(new Set(sets.flat()).size, size * 2, target.code);
  }
});

test('notes become plain text the app can show', () => {
  const out = plainText('- one **bold**\n\n| Date | Day |\n| --- | --- |\n| 5 June | Environment |\n**Head:**');
  assert.strictEqual(out, '• one bold\n\n• Date: Day\n• 5 June: Environment\nHead:');
});

test('slugs are valid for the API', () => {
  assert.strictEqual(slugify('Consumer: Rights & Protection!'), 'consumer-rights-protection');
});
