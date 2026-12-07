import { BadRequestException } from '@nestjs/common';
import { Prisma, QuestionStatus, SubmissionStatus } from '@prisma/client';
import {
  cleanPointsHit,
  isWrittenType,
  maxAnswerLength,
  parseWrittenSpec,
} from '../written/written-spec';

/**
 * Written homework: an assignment may carry one SHORT_ANSWER / LONG_ANSWER
 * question. Students see only the stem until their submission is marked;
 * teachers mark by ticking the model answer's points.
 */
export const ASSIGNMENT_QUESTION_SELECT = {
  id: true,
  type: true,
  stem: true,
  explanation: true,
  answerSpec: true,
} satisfies Prisma.QuestionSelect;

export type AssignmentQuestion = Prisma.QuestionGetPayload<{
  select: typeof ASSIGNMENT_QUESTION_SELECT;
}>;

/** Where clause for a question a teacher may attach. */
export function attachableQuestionWhere(
  questionId: string,
): Prisma.QuestionWhereInput {
  return {
    id: questionId,
    deletedAt: null,
    status: QuestionStatus.PUBLISHED,
  };
}

export function assertAttachable(
  question: { type: string; answerSpec: unknown } | null,
) {
  if (!question) throw new BadRequestException('Question not found');
  if (!isWrittenType(question.type)) {
    throw new BadRequestException(
      'Only short or long answer questions can be set as homework',
    );
  }
  if (!parseWrittenSpec(question.answerSpec)) {
    throw new BadRequestException('Question has no usable model answer');
  }
}

export function isMarked(status: SubmissionStatus | null | undefined) {
  return (
    status === SubmissionStatus.GRADED || status === SubmissionStatus.RETURNED
  );
}

/** The question as one viewer may see it; the key only when `reveal`. */
export function questionView(
  question: AssignmentQuestion | null | undefined,
  reveal: boolean,
) {
  if (!question) return null;
  const spec = parseWrittenSpec(question.answerSpec);
  return {
    id: question.id,
    type: question.type,
    stem: question.stem,
    maxLength: maxAnswerLength(question.type),
    pointCount: spec?.points.length ?? 0,
    ...(reveal && spec
      ? {
          modelAnswer: spec.model,
          points: spec.points,
          explanation: question.explanation,
        }
      : {}),
  };
}

/** Validates ticked points and works out the marks when none are given. */
export function markFromPoints(params: {
  question: AssignmentQuestion | null | undefined;
  pointsHit: number[] | undefined;
  marksAwarded: number | undefined;
  maxMarks: number;
}): { pointsHit: number[] | undefined; marksAwarded: number } {
  const { question, pointsHit, maxMarks } = params;
  let clean: number[] | undefined;
  let computed: number | undefined;
  if (pointsHit !== undefined) {
    const spec = question ? parseWrittenSpec(question.answerSpec) : null;
    if (!spec) {
      throw new BadRequestException(
        'pointsHit needs an assignment with a written question',
      );
    }
    const c = cleanPointsHit(pointsHit, spec.points.length);
    if (!c) throw new BadRequestException('pointsHit out of range');
    clean = c;
    computed = Math.round((maxMarks * c.length) / spec.points.length);
  }
  const marks = params.marksAwarded ?? computed;
  if (marks === undefined) {
    throw new BadRequestException('marksAwarded or pointsHit is required');
  }
  if (marks > maxMarks) {
    throw new BadRequestException('marksAwarded exceeds maxMarks');
  }
  return { pointsHit: clean, marksAwarded: marks };
}

export function assertAnswerLength(
  question: { type: string } | null | undefined,
  textAnswer: string | undefined,
) {
  if (!question) return;
  const text = textAnswer?.trim() ?? '';
  if (!text) {
    throw new BadRequestException('Write your answer to submit');
  }
  if (text.length > maxAnswerLength(question.type)) {
    throw new BadRequestException(
      `Answer is longer than ${maxAnswerLength(question.type)} characters`,
    );
  }
}
