import { BadRequestException } from '@nestjs/common';
import {
  MAX_IMPORT_ROWS,
  normalizeName,
  validateImportRows,
  type ImportRow,
  type RowResult,
  type TaxonomyIndex,
} from './questions.import';

const taxonomy: TaxonomyIndex = {
  subjects: new Map([
    [
      normalizeName('Indian Polity'),
      {
        id: 'sub-polity',
        name: 'Indian Polity',
        topics: new Map([[normalizeName('Fundamental Rights'), 'top-fr']]),
      },
    ],
    [
      normalizeName('Kerala History'),
      { id: 'sub-history', name: 'Kerala History', topics: new Map() },
    ],
  ]),
};

const now = new Date('2026-11-13T10:00:00Z');

function base(extra: ImportRow = {}): ImportRow {
  return {
    stem_en: 'Capital of Kerala?',
    option_a_en: 'Kochi',
    option_b_en: 'Thiruvananthapuram',
    correct: 'b',
    ...extra,
  };
}

function one(row: ImportRow): RowResult {
  return validateImportRows([row], taxonomy, now)[0];
}

function errorsOf(result: RowResult): string[] {
  return result.ok ? [] : result.errors;
}

describe('validateImportRows', () => {
  it('accepts a minimal MCQ', () => {
    const result = one(base());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.row).toBe(1);
    expect(result.value.type).toBe('MCQ');
    expect(result.value.difficulty).toBe('MEDIUM');
    expect(result.value.options.map((o) => [o.key, o.isCorrect])).toEqual([
      ['A', false],
      ['B', true],
    ]);
    expect(result.value.tags).toEqual([]);
    expect(result.value.isPremium).toBe(false);
  });

  it('reports every problem in a row at once', () => {
    const errors = errorsOf(one(base({ stem_en: '', correct: 'E' })));
    expect(errors).toHaveLength(2);
    expect(errors.join(' ')).toContain('stem_en');
    expect(errors.join(' ')).toContain('"E" is not one of the options A–B');
  });

  it('rejects gaps in options', () => {
    const errors = errorsOf(
      one(base({ option_c_en: '', option_d_en: 'Kollam' })),
    );
    expect(errors.join(' ')).toContain('option_c_en');
  });

  it('needs exactly one correct answer for MCQ', () => {
    const errors = errorsOf(one(base({ correct: 'A;B' })));
    expect(errors.join(' ')).toContain('MULTIPLE_CORRECT');
  });

  it('accepts several correct answers for MULTIPLE_CORRECT', () => {
    const result = one(
      base({
        type: 'multiple_correct',
        option_c_en: 'Kollam',
        correct: 'A, C',
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value.options.filter((o) => o.isCorrect).map((o) => o.key),
    ).toEqual(['A', 'C']);
  });

  it('resolves subject and topic ignoring case and spaces', () => {
    const result = one(
      base({ subject: '  indian  POLITY ', topic: 'fundamental rights' }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.subjectId).toBe('sub-polity');
    expect(result.value.topicId).toBe('top-fr');
  });

  it('names both topic and subject when the topic is under another subject', () => {
    const errors = errorsOf(
      one(base({ subject: 'Kerala History', topic: 'Fundamental Rights' })),
    );
    expect(errors.join(' ')).toContain('Fundamental Rights');
    expect(errors.join(' ')).toContain('Kerala History');
  });

  it('lists known subjects for an unknown subject', () => {
    const errors = errorsOf(one(base({ subject: 'Astrology' })));
    expect(errors.join(' ')).toContain('Indian Polity');
    expect(errors.join(' ')).toContain('Kerala History');
  });

  it('flags text garbled by a non-UTF-8 save', () => {
    const errors = errorsOf(one(base({ stem_ml: 'à´�' })));
    expect(errors.join(' ')).toContain('Save as CSV UTF-8');
  });

  it('flags the same question twice in one file', () => {
    const results = validateImportRows(
      [base(), base({ stem_en: ' capital of  KERALA? ' })],
      taxonomy,
      now,
    );
    expect(results[0].ok).toBe(true);
    expect(errorsOf(results[1]).join(' ')).toContain('same question as row 1');
  });

  it('checks the year range', () => {
    expect(errorsOf(one(base({ year: '1949' }))).join(' ')).toContain('year');
    expect(errorsOf(one(base({ year: '2027' }))).join(' ')).toContain('year');
    expect(one(base({ year: '2024' })).ok).toBe(true);
  });

  it('rejects unknown columns so typos get caught', () => {
    expect(errorsOf(one(base({ optoin_c_en: 'x' }))).join(' ')).toContain(
      'optoin_c_en',
    );
  });

  it('parses tags, premium flag, explanation and Malayalam', () => {
    const result = one(
      base({
        stem_ml: 'കേരളത്തിന്റെ തലസ്ഥാനം?',
        explanation_en: 'Thiruvananthapuram has been the capital since 1956.',
        tags: 'kerala; capitals ;',
        is_premium: 'Yes',
        difficulty: 'easy',
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.stem).toEqual({
      en: 'Capital of Kerala?',
      ml: 'കേരളത്തിന്റെ തലസ്ഥാനം?',
    });
    expect(result.value.explanation?.en).toContain('1956');
    expect(result.value.tags).toEqual(['kerala', 'capitals']);
    expect(result.value.isPremium).toBe(true);
    expect(result.value.difficulty).toBe('EASY');
  });

  it(`rejects more than ${MAX_IMPORT_ROWS} rows`, () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => base());
    expect(() => validateImportRows(rows, taxonomy, now)).toThrow(
      BadRequestException,
    );
  });
});

describe('validateImportRows: typed answers', () => {
  it('imports a NUMERIC row from answer, tolerance and unit', () => {
    const result = one({
      stem_en: 'Speed in km/h for 180 km in 3 hours?',
      type: 'numeric',
      answer: '60',
      tolerance: '0.5',
      unit: 'km/h',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.type).toBe('NUMERIC');
    expect(result.value.options).toEqual([]);
    expect(result.value.answerSpec).toEqual({
      kind: 'numeric',
      value: 60,
      tolerance: 0.5,
      unit: 'km/h',
    });
  });

  it('splits FILL_BLANK answers on |', () => {
    const result = one({
      stem_en: 'The Periyar flows into the ____ Sea.',
      type: 'FILL_BLANK',
      answer: 'Arabian | അറബിക്കടൽ',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.answerSpec).toEqual({
      kind: 'text',
      accepted: ['Arabian', 'അറബിക്കടൽ'],
    });
  });

  it('refuses options, a missing answer or a non-number', () => {
    expect(
      errorsOf(one({ ...base(), type: 'NUMERIC', answer: '4' })).join(' '),
    ).toContain('have no options');
    expect(
      errorsOf(one({ stem_en: 'Q?', type: 'FILL_BLANK' })).join(' '),
    ).toContain('answer is empty');
    expect(
      errorsOf(one({ stem_en: 'Q?', type: 'NUMERIC', answer: 'sixty' })),
    ).toHaveLength(1);
  });
});

describe('validateImportRows: written answers', () => {
  it('imports a model answer and marking points', () => {
    const result = one({
      stem_en: 'Explain photosynthesis.',
      type: 'LONG_ANSWER',
      answer: 'Plants make food from light.',
      answer_ml: 'സസ്യങ്ങൾ പ്രകാശത്തിൽ നിന്ന് ആഹാരം ഉണ്ടാക്കുന്നു.',
      points: 'Uses sunlight | Needs chlorophyll',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.options).toEqual([]);
    expect(result.value.answerSpec).toMatchObject({
      kind: 'written',
      model: { en: 'Plants make food from light.' },
      points: [{ en: 'Uses sunlight' }, { en: 'Needs chlorophyll' }],
    });
  });

  it('needs both the model answer and points', () => {
    expect(
      errorsOf(one({ stem_en: 'Q?', type: 'SHORT_ANSWER', answer: 'A' })).join(
        ' ',
      ),
    ).toContain('points');
  });
});
