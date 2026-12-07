import { BadRequestException } from '@nestjs/common';
import { QuestionDifficulty, QuestionType } from '@prisma/client';
import {
  normalizeDifficulty,
  normalizeType,
  requireLocalizedText,
  validateMcqOptions,
  type LocalizedText,
  type QuestionOptionInput,
} from './questions.validation';
import {
  answerSpecErrors,
  isTypedType,
  parseAnswerSpec,
  type AnswerSpec,
} from '../quizzes/typed-answers';
import {
  isWrittenType,
  parseWrittenSpec,
  writtenSpecErrors,
  type WrittenSpec,
} from '../written/written-spec';

/** One CSV data row: lower-cased header -> cell text. */
export type ImportRow = Record<string, string>;

export type TaxonomyIndex = {
  /** Keyed by normalizeName(subject name). Topic map is normalizeName(topic name) -> id. */
  subjects: Map<
    string,
    { id: string; name: string; topics: Map<string, string> }
  >;
};

export type ValidRow = {
  row: number;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  stem: LocalizedText;
  explanation?: LocalizedText;
  options: QuestionOptionInput[];
  /** NUMERIC / FILL_BLANK key, or the model answer and points of a written question. */
  answerSpec?: AnswerSpec | WrittenSpec;
  subjectId?: string;
  topicId?: string;
  year?: number;
  source?: string;
  paperCode?: string;
  paperQuestionNo?: number;
  examDate?: Date;
  keyStatus?: string;
  paperUrl?: string;
  keyUrl?: string;
  tags: string[];
  isPremium: boolean;
};

export type RowResult =
  | { row: number; ok: true; value: ValidRow }
  | { row: number; ok: false; errors: string[] };

export const MAX_IMPORT_ROWS = 500;
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
const IMPORT_TYPES: QuestionType[] = [
  QuestionType.MCQ,
  QuestionType.MULTIPLE_CORRECT,
  QuestionType.TRUE_FALSE,
  QuestionType.NUMERIC,
  QuestionType.FILL_BLANK,
  QuestionType.SHORT_ANSWER,
  QuestionType.LONG_ANSWER,
];

export const IMPORT_COLUMNS: readonly string[] = [
  'stem_en',
  'stem_ml',
  'stem_hi',
  ...LETTERS.flatMap((l) => [
    `option_${l.toLowerCase()}_en`,
    `option_${l.toLowerCase()}_ml`,
    `option_${l.toLowerCase()}_hi`,
  ]),
  'correct',
  'answer',
  'answer_ml',
  'points',
  'tolerance',
  'unit',
  'type',
  'difficulty',
  'subject',
  'topic',
  'explanation_en',
  'explanation_ml',
  'explanation_hi',
  'year',
  'source',
  'tags',
  'is_premium',
  'paper_code',
  'question_no',
  'exam_date',
  'key_status',
  'paper_url',
  'key_url',
];
const ALLOWED = new Set(IMPORT_COLUMNS);
const TRUE_WORDS = new Set(['yes', 'true', '1', 'y']);
const FALSE_WORDS = new Set(['no', 'false', '0', 'n', '']);

export function normalizeName(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

function text(en: string, ml: string, hi = ''): LocalizedText {
  return { en, ...(ml ? { ml } : {}), ...(hi ? { hi } : {}) };
}

function attempt(errors: string[], fn: () => void) {
  try {
    fn();
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }
}

/**
 * NUMERIC: `answer` is the number, `tolerance` and `unit` are optional.
 * FILL_BLANK: `answer` lists the accepted answers separated by `|`.
 * Option and correct columns must stay empty.
 */
function typedAnswerCells(
  type: QuestionType,
  cell: (col: string) => string,
  errors: string[],
): AnswerSpec | undefined {
  const optionFilled = LETTERS.some((l) =>
    ['en', 'ml', 'hi'].some((lang) => cell(`option_${l.toLowerCase()}_${lang}`)),
  );
  if (optionFilled || cell('correct'))
    errors.push(
      `${type} questions have no options: leave option_* and correct empty and use answer.`,
    );
  if (!cell('answer')) {
    errors.push(
      type === QuestionType.NUMERIC
        ? 'answer is empty: give the number, e.g. 42 or 3.5.'
        : 'answer is empty: give the accepted answers separated by |, e.g. Delhi|New Delhi.',
    );
    return undefined;
  }
  const raw =
    type === QuestionType.NUMERIC
      ? {
          value: cell('answer').replace(/,/g, ''),
          tolerance: cell('tolerance') || 0,
          unit: cell('unit'),
        }
      : { accepted: cell('answer').split('|') };
  const problems = answerSpecErrors(type, raw);
  if (problems.length) {
    errors.push(...problems);
    return undefined;
  }
  return parseAnswerSpec(type, raw) ?? undefined;
}

/**
 * SHORT_ANSWER / LONG_ANSWER: `answer` (+ `answer_ml`) is the model answer,
 * `points` lists the marking points separated by `|`. No options.
 */
function writtenAnswerCells(
  type: QuestionType,
  cell: (col: string) => string,
  errors: string[],
): WrittenSpec | undefined {
  const optionFilled = LETTERS.some((l) =>
    ['en', 'ml', 'hi'].some((lang) => cell(`option_${l.toLowerCase()}_${lang}`)),
  );
  if (optionFilled || cell('correct'))
    errors.push(
      `${type} questions have no options: leave option_* and correct empty and use answer and points.`,
    );
  if (!cell('answer') || !cell('points')) {
    errors.push(
      'Written questions need answer (the model answer) and points (marking points separated by |).',
    );
    return undefined;
  }
  const raw = {
    model: { en: cell('answer'), ml: cell('answer_ml') },
    points: cell('points')
      .split('|')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((en) => ({ en })),
  };
  const problems = writtenSpecErrors(raw);
  if (problems.length) {
    errors.push(...problems);
    return undefined;
  }
  return parseWrittenSpec(raw) ?? undefined;
}

function validateRow(
  raw: ImportRow,
  row: number,
  taxonomy: TaxonomyIndex,
  now: Date,
): RowResult {
  const errors: string[] = [];
  const cells: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    const col = normalizeName(key);
    if (!col) continue;
    if (!ALLOWED.has(col)) {
      errors.push(
        `Unknown column "${col}". Check the spelling against the template.`,
      );
      continue;
    }
    cells[col] = (value ?? '').trim();
  }
  const cell = (col: string) => cells[col] ?? '';

  if (Object.values(cells).some((v) => v.includes('�'))) {
    errors.push(
      'Some text is garbled (�). In Excel choose File → Save as CSV UTF-8, then upload again.',
    );
  }

  let type = QuestionType.MCQ as QuestionType;
  attempt(errors, () => {
    type = normalizeType(cell('type').toUpperCase() || undefined);
    if (!IMPORT_TYPES.includes(type)) {
      throw new Error(
        `type "${cell('type')}" can't be imported; use MCQ, MULTIPLE_CORRECT, TRUE_FALSE, NUMERIC, FILL_BLANK, SHORT_ANSWER or LONG_ANSWER`,
      );
    }
  });
  let difficulty = QuestionDifficulty.MEDIUM as QuestionDifficulty;
  attempt(errors, () => {
    difficulty = normalizeDifficulty(
      cell('difficulty').toUpperCase() || undefined,
    );
  });

  if (!cell('stem_en'))
    errors.push('stem_en is empty: every question needs English text.');
  const stem = text(cell('stem_en'), cell('stem_ml'), cell('stem_hi'));

  const options: QuestionOptionInput[] = [];
  let answerSpec: AnswerSpec | WrittenSpec | undefined;
  if (isTypedType(type)) {
    answerSpec = typedAnswerCells(type, cell, errors);
  } else if (isWrittenType(type)) {
    answerSpec = writtenAnswerCells(type, cell, errors);
  } else {
    // Options: letters in order, no gaps.
    let gapAt: string | null = null;
    for (const letter of LETTERS) {
      const l = letter.toLowerCase();
      const en = cell(`option_${l}_en`);
      const ml = cell(`option_${l}_ml`);
      const hi = cell(`option_${l}_hi`);
      if (!en) {
        if (ml || hi)
          errors.push(
            `option_${l}_${ml ? 'ml' : 'hi'} is filled but option_${l}_en is empty.`,
          );
        gapAt ??= `option_${l}_en`;
        continue;
      }
      if (gapAt) {
        errors.push(
          `${gapAt} is empty but a later option is filled. Fill options in order A, B, C…`,
        );
        gapAt = null;
      }
      options.push({
        key: letter,
        text: text(en, ml, hi),
        isCorrect: false,
        sortOrder: options.length + 1,
      });
    }
    if (options.length < 2)
      errors.push(
        'At least two options are needed (option_a_en and option_b_en).',
      );

    const range = options.length ? `A–${options[options.length - 1].key}` : 'A–B';
    const picks = cell('correct')
      .split(/[;,]/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (!picks.length)
      errors.push('correct is empty: give the right option letter, e.g. B.');
    for (const pick of picks) {
      const option = options.find((o) => o.key === pick);
      if (option) option.isCorrect = true;
      else errors.push(`correct: "${pick}" is not one of the options ${range}.`);
    }
    if (type !== QuestionType.MULTIPLE_CORRECT && picks.length > 1) {
      errors.push(
        'Only one correct answer is allowed. For several, set type to MULTIPLE_CORRECT.',
      );
    } else if (
      type === QuestionType.MCQ &&
      options.length >= 2 &&
      picks.length === 1 &&
      errors.length === 0
    ) {
      attempt(errors, () => validateMcqOptions(options));
    }

  }

  let explanation: LocalizedText | undefined;
  if (cell('explanation_en')) {
    attempt(errors, () => {
      explanation = requireLocalizedText(
        text(
          cell('explanation_en'),
          cell('explanation_ml'),
          cell('explanation_hi'),
        ),
        'explanation',
      );
    });
  } else if (cell('explanation_ml') || cell('explanation_hi')) {
    errors.push(
      'explanation_ml/explanation_hi is filled but explanation_en is empty.',
    );
  }

  let subjectId: string | undefined;
  let topicId: string | undefined;
  if (cell('subject')) {
    const subject = taxonomy.subjects.get(normalizeName(cell('subject')));
    if (!subject) {
      const known = [...taxonomy.subjects.values()]
        .map((s) => s.name)
        .slice(0, 10);
      errors.push(
        `subject "${cell('subject')}" isn't in this exam.${known.length ? ` Known subjects: ${known.join(', ')}.` : ''}`,
      );
    } else {
      subjectId = subject.id;
      if (cell('topic')) {
        topicId = subject.topics.get(normalizeName(cell('topic')));
        if (!topicId)
          errors.push(
            `topic "${cell('topic')}" isn't under subject "${subject.name}".`,
          );
      }
    }
  } else if (cell('topic')) {
    errors.push('topic needs a subject column too.');
  }

  let year: number | undefined;
  if (cell('year')) {
    const y = Number(cell('year'));
    const max = now.getUTCFullYear();
    if (!Number.isInteger(y) || y < 1950 || y > max)
      errors.push(`year must be a whole number from 1950 to ${max}.`);
    else year = y;
  }

  if (cell('source').length > 255)
    errors.push('source is longer than 255 characters.');

  if (cell('paper_code').length > 64)
    errors.push('paper_code is longer than 64 characters.');
  let paperQuestionNo: number | undefined;
  if (cell('question_no')) {
    const n = Number(cell('question_no'));
    if (!Number.isInteger(n) || n < 1 || n > 999)
      errors.push('question_no must be a whole number from 1 to 999.');
    else paperQuestionNo = n;
  }
  let examDate: Date | undefined;
  if (cell('exam_date')) {
    const d = new Date(`${cell('exam_date')}T00:00:00.000Z`);
    // The round trip rejects dates such as 31 February, which Date would roll over.
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(cell('exam_date')) ||
      Number.isNaN(d.getTime()) ||
      d.toISOString().slice(0, 10) !== cell('exam_date')
    )
      errors.push('exam_date must be a real date written as YYYY-MM-DD.');
    else examDate = d;
  }
  const keyStatus = cell('key_status').toUpperCase() || undefined;
  if (keyStatus && !['PROVISIONAL', 'FINAL'].includes(keyStatus))
    errors.push('key_status must be provisional or final.');
  for (const col of ['paper_url', 'key_url']) {
    if (cell(col) && !/^https:\/\/\S+$/.test(cell(col)))
      errors.push(`${col} must be a link starting with https://.`);
  }

  const premiumWord = cell('is_premium').toLowerCase();
  let isPremium = false;
  if (TRUE_WORDS.has(premiumWord)) isPremium = true;
  else if (!FALSE_WORDS.has(premiumWord))
    errors.push('is_premium must be yes or no.');

  const tags = cell('tags')
    .split(';')
    .map((t) => t.trim())
    .filter(Boolean);

  if (errors.length) return { row, ok: false, errors };
  return {
    row,
    ok: true,
    value: {
      row,
      type,
      difficulty,
      stem,
      explanation,
      options,
      ...(answerSpec ? { answerSpec } : {}),
      subjectId,
      topicId,
      year,
      source: cell('source') || undefined,
      paperCode: cell('paper_code') || undefined,
      paperQuestionNo,
      examDate,
      keyStatus,
      paperUrl: cell('paper_url') || undefined,
      keyUrl: cell('key_url') || undefined,
      tags,
      isPremium,
    },
  };
}

/** Checks every row (1-based, header excluded) and reports all problems per row. */
export function validateImportRows(
  rows: ImportRow[],
  taxonomy: TaxonomyIndex,
  now = new Date(),
): RowResult[] {
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new BadRequestException(
      `At most ${MAX_IMPORT_ROWS} rows per import. Split the file.`,
    );
  }
  const seen = new Map<string, number>();
  return rows.map((raw, index) => {
    const row = index + 1;
    const result = validateRow(raw, row, taxonomy, now);
    const lower = Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [normalizeName(k), v ?? '']),
    );
    const key = [
      lower.stem_en,
      ...LETTERS.map((l) => lower[`option_${l.toLowerCase()}_en`] ?? ''),
    ]
      .map((v) => normalizeName(v ?? ''))
      .join('|');
    if (normalizeName(lower.stem_en ?? '')) {
      const first = seen.get(key);
      if (first) {
        const message = `This is the same question as row ${first}.`;
        return result.ok
          ? { row, ok: false, errors: [message] }
          : { ...result, errors: [...result.errors, message] };
      }
      seen.set(key, row);
    }
    return result;
  });
}
