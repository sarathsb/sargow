import { BadRequestException } from '@nestjs/common';
import { QuestionType } from '@prisma/client';
import {
  assertPublishable,
  requireLocalizedText,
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
});
