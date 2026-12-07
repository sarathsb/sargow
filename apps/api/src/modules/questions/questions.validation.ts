import { BadRequestException } from '@nestjs/common';
import { QuestionDifficulty, QuestionType } from '@prisma/client';
import { CONTENT_LOCALES } from '../../common/localized';
import {
  answerSpecErrors,
  isTypedType,
  parseAnswerSpec,
} from '../quizzes/typed-answers';
import {
  isWrittenType,
  parseWrittenSpec,
  writtenSpecErrors,
} from '../written/written-spec';

export type LocalizedText = Record<string, string>;

export type QuestionOptionInput = {
  key: string;
  text: LocalizedText;
  isCorrect: boolean;
  sortOrder?: number;
};

export function requireLocalizedText(
  value: unknown,
  field: string,
): LocalizedText {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException(`${field} must be a localized object`);
  }
  const record = value as Record<string, unknown>;
  const en = typeof record.en === 'string' ? record.en.trim() : '';
  if (!en) {
    throw new BadRequestException(`${field}.en is required`);
  }
  const out: LocalizedText = {};
  for (const [k, v] of Object.entries(record)) {
    if (!(CONTENT_LOCALES as readonly string[]).includes(k)) {
      throw new BadRequestException(
        `${field}.${k} is not a supported language (en, ml, hi)`,
      );
    }
    if (typeof v === 'string' && v.trim()) out[k] = v.trim();
  }
  return out;
}

export function validateMcqOptions(options: QuestionOptionInput[]) {
  if (!Array.isArray(options) || options.length < 2) {
    throw new BadRequestException('MCQ requires at least 2 options');
  }
  if (options.length > 8) {
    throw new BadRequestException('MCQ supports at most 8 options');
  }

  const keys = new Set<string>();
  let correctCount = 0;

  for (const [index, option] of options.entries()) {
    if (!option?.key?.trim()) {
      throw new BadRequestException(`Option ${index + 1} key is required`);
    }
    const key = option.key.trim().toUpperCase();
    if (keys.has(key)) {
      throw new BadRequestException(`Duplicate option key: ${key}`);
    }
    keys.add(key);
    requireLocalizedText(option.text, `options[${index}].text`);
    if (option.isCorrect) correctCount += 1;
  }

  if (correctCount !== 1) {
    throw new BadRequestException('MCQ requires exactly one correct option');
  }
}

/**
 * Checks the answer shape for a question type: options for option types, a
 * valid answerSpec and no options for typed ones (NUMERIC, FILL_BLANK).
 */
export function validateAnswerShape(
  type: QuestionType,
  options: QuestionOptionInput[],
  answerSpec: unknown,
) {
  if (isTypedType(type) || isWrittenType(type)) {
    if (options.length) {
      throw new BadRequestException(
        'Typed-answer and written questions have no options; set answerSpec instead',
      );
    }
    const errors = isWrittenType(type)
      ? writtenSpecErrors(answerSpec)
      : answerSpecErrors(type, answerSpec);
    if (errors.length) throw new BadRequestException(errors[0]);
    return;
  }
  if (type === QuestionType.MCQ) {
    validateMcqOptions(options);
    return;
  }
  if (options.length < 2) {
    throw new BadRequestException('Add at least 2 options');
  }
}

/** The answerSpec to store for a type (after validateAnswerShape), or null. */
export function storedAnswerSpec(type: QuestionType, raw: unknown) {
  if (isWrittenType(type)) return parseWrittenSpec(raw);
  return parseAnswerSpec(type, raw);
}

export function assertPublishable(input: {
  type: QuestionType;
  stem: unknown;
  explanation?: unknown;
  examId?: string | null;
  options: QuestionOptionInput[];
  answerSpec?: unknown;
}) {
  if (!input.examId) {
    throw new BadRequestException('Published questions require an exam');
  }
  requireLocalizedText(input.stem, 'stem');
  // Learners see the explanation after answering; publishing without one is not allowed.
  const explanation = input.explanation as
    Record<string, unknown> | null | undefined;
  if (typeof explanation?.en !== 'string' || !explanation.en.trim()) {
    throw new BadRequestException(
      'Add an explanation before publishing: learners see it after they answer',
    );
  }

  if (input.type === QuestionType.MCQ) {
    validateMcqOptions(input.options);
    return;
  }

  if (isTypedType(input.type) || isWrittenType(input.type)) {
    validateAnswerShape(input.type, input.options, input.answerSpec);
    return;
  }

  // Future types: keep architecture open without full implementation yet.
  if (!input.options?.length) {
    throw new BadRequestException(
      'Options are required for this question type',
    );
  }
}

export function normalizeDifficulty(value?: string): QuestionDifficulty {
  if (!value) return QuestionDifficulty.MEDIUM;
  if (
    !Object.values(QuestionDifficulty).includes(value as QuestionDifficulty)
  ) {
    throw new BadRequestException('Invalid difficulty');
  }
  return value as QuestionDifficulty;
}

export function normalizeType(value?: string): QuestionType {
  if (!value) return QuestionType.MCQ;
  if (!Object.values(QuestionType).includes(value as QuestionType)) {
    throw new BadRequestException('Invalid question type');
  }
  return value as QuestionType;
}
