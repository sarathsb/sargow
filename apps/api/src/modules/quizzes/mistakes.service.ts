import { Injectable, NotFoundException } from '@nestjs/common';
import { QuestionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { studyDay } from '../progress/learner-tracking';
import { nextCardState, sameKeys } from './mistakes';
import {
  checkTyped,
  correctAnswerOf,
  typedAnswerOf,
  typedOf,
} from './typed-answers';

const PAGE = 100;
/** Learners only ever see published, live questions. */
const VISIBLE = { status: QuestionStatus.PUBLISHED, deletedAt: null };

@Injectable()
export class MistakesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Open cards, most overdue first. Options never say which one is right. */
  async list(userId: string, now = new Date()) {
    const today = studyDay(now);
    const where = { userId, resolvedAt: null, question: VISIBLE };
    const [total, due, cards] = await Promise.all([
      this.prisma.mistakeCard.count({ where }),
      this.prisma.mistakeCard.count({
        where: { ...where, dueOn: { lte: today } },
      }),
      this.prisma.mistakeCard.findMany({
        where,
        orderBy: [{ dueOn: 'asc' }, { createdAt: 'asc' }],
        take: PAGE,
        include: {
          question: {
            select: {
              stem: true,
              type: true,
              options: {
                select: { key: true, text: true },
                orderBy: { sortOrder: 'asc' },
              },
              topic: { select: { name: true } },
            },
          },
        },
      }),
    ]);
    return {
      total,
      due,
      cards: cards.map((c) => ({
        questionId: c.questionId,
        stage: c.stage,
        due: c.dueOn.getTime() <= today.getTime(),
        dueOn: c.dueOn.toISOString().slice(0, 10),
        stem: c.question.stem,
        type: c.question.type,
        topic: c.question.topic?.name ?? null,
        options: c.question.options,
      })),
    };
  }

  async answer(
    userId: string,
    questionId: string,
    selectedKeys: string[],
    now = new Date(),
  ) {
    const card = await this.prisma.mistakeCard.findFirst({
      where: { userId, questionId, resolvedAt: null, question: VISIBLE },
      include: {
        question: {
          select: {
            type: true,
            answerSpec: true,
            explanation: true,
            options: { select: { key: true, isCorrect: true } },
          },
        },
      },
    });
    if (!card) throw new NotFoundException('Card not found');

    const correctKeys = card.question.options
      .filter((o) => o.isCorrect)
      .map((o) => o.key);
    const typed = typedOf(card.question);
    const correct = typed
      ? typed.spec != null &&
        checkTyped(typed.spec, typedAnswerOf(selectedKeys))
      : sameKeys(selectedKeys, correctKeys);
    const next = nextCardState(card, correct, studyDay(now));
    await this.prisma.mistakeCard.update({
      where: { userId_questionId: { userId, questionId } },
      data: {
        stage: next.stage,
        dueOn: next.dueOn,
        resolvedAt: next.resolved ? now : null,
      },
    });
    return {
      correct,
      correctKeys,
      ...correctAnswerOf(card.question),
      explanation: card.question.explanation,
      resolved: next.resolved,
      nextDueOn: next.resolved ? null : next.dueOn.toISOString().slice(0, 10),
    };
  }
}
