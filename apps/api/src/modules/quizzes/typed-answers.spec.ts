import { QuestionType } from '@prisma/client';
import { scoreAttemptAnswers } from './scoring';
import {
  answerSpecErrors,
  checkTyped,
  correctAnswerOf,
  displayAnswer,
  normalizeTyped,
  parseAnswerSpec,
  parseTypedNumber,
  typedAnswerOf,
  typedOf,
} from './typed-answers';

describe('typed answers', () => {
  it('normalizes case, spaces and surrounding punctuation', () => {
    expect(normalizeTyped('  "New   Delhi." ')).toBe('new delhi');
    expect(normalizeTyped('അറബിക്കടൽ')).toBe('അറബിക്കടൽ');
  });

  it('reads plain, signed, decimal and grouped numbers only', () => {
    expect(parseTypedNumber('1,250')).toBe(1250);
    expect(parseTypedNumber('.5')).toBe(0.5);
    expect(parseTypedNumber('-3.25')).toBe(-3.25);
    expect(parseTypedNumber('12cm')).toBeNull();
    expect(parseTypedNumber('1e3')).toBeNull();
    expect(parseTypedNumber('')).toBeNull();
  });

  it('checks numbers within the tolerance', () => {
    const spec = { kind: 'numeric' as const, value: 9.8, tolerance: 0.1 };
    expect(checkTyped(spec, '9.9')).toBe(true);
    expect(checkTyped(spec, '9.7')).toBe(true);
    expect(checkTyped(spec, '9.95')).toBe(false);
    expect(checkTyped(spec, 'nine')).toBe(false);
    const exact = { kind: 'numeric' as const, value: 0.3, tolerance: 0 };
    expect(checkTyped(exact, String(0.1 + 0.2))).toBe(true);
  });

  it('accepts any listed text answer and never an empty one', () => {
    const spec = { kind: 'text' as const, accepted: ['Arabian', 'അറബിക്കടൽ'] };
    expect(checkTyped(spec, 'arabian')).toBe(true);
    expect(checkTyped(spec, ' അറബിക്കടൽ ')).toBe(true);
    expect(checkTyped(spec, 'Bay of Bengal')).toBe(false);
    expect(checkTyped(spec, '  ')).toBe(false);
  });

  it('parses specs for the right type only', () => {
    expect(parseAnswerSpec(QuestionType.NUMERIC, { value: '42' })).toEqual({
      kind: 'numeric',
      value: 42,
      tolerance: 0,
    });
    expect(
      parseAnswerSpec(QuestionType.NUMERIC, { value: 1, tolerance: -1 }),
    ).toBeNull();
    expect(
      parseAnswerSpec(QuestionType.FILL_BLANK, { accepted: [' ', '..'] }),
    ).toBeNull();
    expect(parseAnswerSpec(QuestionType.MCQ, { value: 1 })).toBeNull();
    expect(parseAnswerSpec(QuestionType.NUMERIC, null)).toBeNull();
  });

  it('reports admin spec problems', () => {
    expect(answerSpecErrors(QuestionType.MCQ, undefined)).toEqual([]);
    expect(answerSpecErrors(QuestionType.NUMERIC, { value: 'x' })).toHaveLength(
      1,
    );
    expect(
      answerSpecErrors(QuestionType.FILL_BLANK, {
        accepted: Array.from({ length: 11 }, (_, i) => `a${i}`),
      }),
    ).toEqual(['At most 10 accepted answers']);
    expect(
      answerSpecErrors(QuestionType.FILL_BLANK, {
        accepted: ['x'.repeat(201)],
      }),
    ).toHaveLength(1);
  });

  it('shows the answer for review', () => {
    expect(
      displayAnswer({ kind: 'numeric', value: 60, tolerance: 0, unit: 'km/h' }),
    ).toBe('60 km/h');
    expect(displayAnswer({ kind: 'numeric', value: 9.8, tolerance: 0.1 })).toBe(
      '9.8 (± 0.1)',
    );
    expect(
      correctAnswerOf({
        type: QuestionType.FILL_BLANK,
        answerSpec: { accepted: ['Arabian', 'Arabian Sea'] },
      }),
    ).toEqual({ correctAnswer: 'Arabian' });
    expect(correctAnswerOf({ type: QuestionType.MCQ })).toEqual({});
  });

  it('takes the typed answer from selectedKeys, trimmed and capped', () => {
    expect(typedAnswerOf(['  42 '])).toBe('42');
    expect(typedAnswerOf([])).toBe('');
    expect(typedAnswerOf(['x'.repeat(500)])).toHaveLength(200);
    expect(typedOf({ type: QuestionType.MCQ })).toBeUndefined();
    expect(typedOf({ type: QuestionType.NUMERIC, answerSpec: 'bad' })).toEqual({
      spec: null,
    });
  });
});

describe('scoring typed questions', () => {
  const numeric = typedOf({
    type: QuestionType.NUMERIC,
    answerSpec: { value: 60, tolerance: 0 },
  });

  it('marks right, wrong and skipped typed answers', () => {
    const result = scoreAttemptAnswers({
      negativeMark: 0.25,
      answers: [
        {
          questionId: '1',
          selectedKeys: [' 60 '],
          marks: 2,
          correctKeys: [],
          validOptionKeys: [],
          typed: numeric,
        },
        {
          questionId: '2',
          selectedKeys: ['61'],
          marks: 2,
          correctKeys: [],
          validOptionKeys: [],
          typed: numeric,
        },
        {
          questionId: '3',
          selectedKeys: [],
          marks: 2,
          correctKeys: [],
          validOptionKeys: [],
          typed: numeric,
        },
      ],
    });
    expect(result.correctCount).toBe(1);
    expect(result.wrongCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(Number(result.score)).toBe(1.75);
  });

  it('never marks a typed answer right when the key is broken', () => {
    const result = scoreAttemptAnswers({
      negativeMark: null,
      answers: [
        {
          questionId: '1',
          selectedKeys: ['60'],
          marks: 1,
          correctKeys: [],
          validOptionKeys: [],
          typed: { spec: null },
        },
      ],
    });
    expect(result.correctCount).toBe(0);
  });
});
