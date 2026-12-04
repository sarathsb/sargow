import { ConflictException } from '@nestjs/common';
import { QuestionStatus } from '@prisma/client';

type Servable = { status: QuestionStatus; deletedAt: Date | null };

/** Only published, undeleted questions go into a new attempt. */
export function isServable(q: Servable): boolean {
  return q.status === QuestionStatus.PUBLISHED && !q.deletedAt;
}

/** The rows a new attempt gets. Refuses a paper with nothing left to ask. */
export function servableRows<T extends { question: Servable }>(rows: T[]): T[] {
  const served = rows.filter((row) => isServable(row.question));
  if (!served.length) {
    throw new ConflictException('This test is not available right now');
  }
  return served;
}

/** The rows an attempt was started with; all of them when none were recorded. */
export function servedSet<T extends { questionId: string }>(
  rows: T[],
  metadata: unknown,
): T[] {
  const ids = (metadata as { questionIds?: unknown } | null | undefined)
    ?.questionIds;
  if (!Array.isArray(ids)) return rows;
  const served = new Set(ids);
  return rows.filter((row) => served.has(row.questionId));
}

/** The paper's total, unless questions were left out. */
export function maxScoreFor<T extends { marks: number }, P>(
  all: T[],
  served: T[],
  paperTotal: P,
): P | number {
  return served.length === all.length
    ? paperTotal
    : served.reduce((sum, row) => sum + row.marks, 0);
}

/** What the learner sees while answering. Never includes the correct option. */
export function toPlayable<
  T extends {
    marks: number;
    sectionId: string | null;
    question: { id: string; stem: unknown; type: unknown; options: unknown };
  },
>(rows: T[]) {
  return rows.map(({ question, marks, sectionId }) => ({
    id: question.id,
    stem: question.stem,
    type: question.type,
    marks,
    sectionId,
    options: question.options,
  }));
}

const SERVABLE = { status: QuestionStatus.PUBLISHED, deletedAt: null };

/** Lists skip papers with nothing left to ask. */
export const hasServable = { some: { question: SERVABLE } };

/** Marks of the questions a new attempt will leave out. Never selects content. */
export const askedQuery = {
  where: {
    question: {
      OR: [
        { status: { not: QuestionStatus.PUBLISHED } },
        { deletedAt: { not: null } },
      ],
    },
  },
  select: { marks: true },
};

/** Takes left-out questions off the count and total a learner is shown. */
export function askedOnly<
  T extends {
    totalMarks: unknown;
    _count: { questions: number };
    questions?: { marks: number }[];
  },
>(paper: T): Omit<T, 'questions'> {
  const { questions: left = [], ...rest } = paper;
  if (!left.length) return rest;
  const marks = left.reduce((sum, row) => sum + row.marks, 0);
  return {
    ...rest,
    _count: { ...rest._count, questions: rest._count.questions - left.length },
    totalMarks:
      rest.totalMarks == null
        ? rest.totalMarks
        : Number(rest.totalMarks) - marks,
  };
}

type Provenance = {
  year: number | null;
  source: string | null;
  paperCode: string | null;
  paperQuestionNo: number | null;
  examDate: Date | null;
  keyStatus: string | null;
  paperUrl: string | null;
  keyUrl: string | null;
};

/** The source fields a learner sees under an answer. */
export function provenanceOf({
  year,
  source,
  paperCode,
  paperQuestionNo,
  examDate,
  keyStatus,
  paperUrl,
  keyUrl,
}: Provenance) {
  return {
    year,
    source,
    paperCode,
    paperQuestionNo,
    examDate,
    keyStatus,
    paperUrl,
    keyUrl,
  };
}
