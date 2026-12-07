import { BadRequestException } from '@nestjs/common';
import { QuestionType } from '@prisma/client';
import {
  assertPublishable,
  requireLocalizedText,
  validateAnswerShape,
  validateMcqOptions,
} from './questions.validation';

describe('questions.validation', () => {
  it('requires english stem text', () => {
    expect(() => requireLocalizedText({ ml: 'test' }, 'stem')).toThrow(
      BadRequestException,
    );
    expect(requireLocalizedText({ en: ' Hello ' }, 'stem')).toEqual({
      en: 'Hello',
    });
  });

  it('requires exactly one correct MCQ option', () => {
    expect(() =>
      validateMcqOptions([
        { key: 'A', text: { en: 'One' }, isCorrect: false },
        { key: 'B', text: { en: 'Two' }, isCorrect: false },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      validateMcqOptions([
        { key: 'A', text: { en: 'One' }, isCorrect: true },
        { key: 'B', text: { en: 'Two' }, isCorrect: true },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      validateMcqOptions([
        { key: 'A', text: { en: 'One' }, isCorrect: true },
        { key: 'B', text: { en: 'Two' }, isCorrect: false },
      ]),
    ).not.toThrow();
  });

  it('blocks publish without exam or valid MCQ options', () => {
    expect(() =>
      assertPublishable({
        type: QuestionType.MCQ,
        stem: { en: 'Q?' },
        examId: null,
        options: [
          { key: 'A', text: { en: 'One' }, isCorrect: true },
          { key: 'B', text: { en: 'Two' }, isCorrect: false },
        ],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      assertPublishable({
        type: QuestionType.MCQ,
        stem: { en: 'Q?' },
        explanation: { en: 'Because one comes first.' },
        examId: 'exam-1',
        options: [
          { key: 'A', text: { en: 'One' }, isCorrect: true },
          { key: 'B', text: { en: 'Two' }, isCorrect: false },
        ],
      }),
    ).not.toThrow();
  });

  it('blocks publish without an English explanation', () => {
    const input = {
      type: QuestionType.MCQ,
      stem: { en: 'Q?' },
      examId: 'exam-1',
      options: [
        { key: 'A', text: { en: 'One' }, isCorrect: true },
        { key: 'B', text: { en: 'Two' }, isCorrect: false },
      ],
    };
    for (const explanation of [
      null,
      undefined,
      { en: '  ' },
      { ml: 'മാത്രം' },
    ]) {
      expect(() => assertPublishable({ ...input, explanation })).toThrow(
        'Add an explanation before publishing',
      );
    }
  });

  describe('typed-answer questions', () => {
    const publishable = {
      stem: { en: 'Speed of a train covering 180 km in 3 hours?' },
      explanation: { en: '180 ÷ 3 = 60' },
      examId: 'exam-1',
    };

    it('needs a valid answerSpec and no options', () => {
      expect(() =>
        validateAnswerShape(QuestionType.NUMERIC, [], { value: 60 }),
      ).not.toThrow();
      expect(() =>
        validateAnswerShape(QuestionType.NUMERIC, [], undefined),
      ).toThrow(BadRequestException);
      expect(() =>
        validateAnswerShape(
          QuestionType.FILL_BLANK,
          [{ key: 'A', text: { en: 'x' }, isCorrect: true }],
          { accepted: ['x'] },
        ),
      ).toThrow('questions have no options');
    });

    it('still needs two options for option types', () => {
      expect(() =>
        validateAnswerShape(
          QuestionType.TRUE_FALSE,
          [{ key: 'A', text: { en: 'True' }, isCorrect: true }],
          undefined,
        ),
      ).toThrow('Add at least 2 options');
    });

    it('publishes only with a usable key', () => {
      expect(() =>
        assertPublishable({
          ...publishable,
          type: QuestionType.FILL_BLANK,
          options: [],
          answerSpec: { accepted: ['60'] },
        }),
      ).not.toThrow();
      expect(() =>
        assertPublishable({
          ...publishable,
          type: QuestionType.NUMERIC,
          options: [],
          answerSpec: { tolerance: 1 },
        }),
      ).toThrow(BadRequestException);
    });
  });
});

describe('written questions', () => {
  it('need a model answer and points, and no options', () => {
    const good = { model: { en: 'Model' }, points: [{ en: 'Point' }] };
    expect(() =>
      validateAnswerShape(QuestionType.SHORT_ANSWER, [], good),
    ).not.toThrow();
    expect(() =>
      validateAnswerShape(QuestionType.LONG_ANSWER, [], { model: { en: 'M' } }),
    ).toThrow(BadRequestException);
    expect(() =>
      assertPublishable({
        type: QuestionType.LONG_ANSWER,
        stem: { en: 'Explain.' },
        explanation: { en: 'Why.' },
        examId: 'e1',
        options: [],
        answerSpec: good,
      }),
    ).not.toThrow();
  });
});
