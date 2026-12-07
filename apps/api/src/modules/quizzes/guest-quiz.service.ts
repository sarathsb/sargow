import { Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, QuestionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { indiaToday } from './quizzes.service';
import {
  checkTyped,
  correctAnswerOf,
  typedAnswerOf,
  typedOf,
} from './typed-answers';

export type GuestAnswer = { questionId: string; selectedKeys: string[] };

/**
 * One daily quiz without signing in. It is always a past day's quiz, so showing
 * its answers cannot help anyone on today's leaderboard. Nothing is stored.
 */
@Injectable()
export class GuestQuizService {
  constructor(private readonly prisma: PrismaService) {}

  private async latest() {
    const quiz = await this.prisma.quiz.findFirst({
      where: {
        isDaily: true,
        organizationId: null,
        isPremium: false,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        dailyDate: { lt: indiaToday() },
      },
      orderBy: { dailyDate: 'desc' },
      include: {
        questions: {
          where: {
            question: {
              status: QuestionStatus.PUBLISHED,
              deletedAt: null,
              isPremium: false,
            },
          },
          orderBy: { sortOrder: 'asc' },
          include: {
            question: {
              include: { options: { orderBy: { sortOrder: 'asc' } } },
            },
          },
        },
      },
    });
    if (!quiz || !quiz.questions.length)
      throw new NotFoundException('Quiz not found');
    return quiz;
  }

  async get() {
    const quiz = await this.latest();
    return {
      id: quiz.id,
      title: quiz.title,
      questions: quiz.questions.map(({ question }) => ({
        id: question.id,
        stem: question.stem,
        type: question.type,
        options: question.options.map((o) => ({ key: o.key, text: o.text })),
      })),
    };
  }

  async check(quizId: string, answers: GuestAnswer[]) {
    const quiz = await this.latest();
    if (quiz.id !== quizId) throw new NotFoundException('Quiz not found');
    const chosen = new Map(answers.map((a) => [a.questionId, a.selectedKeys]));
    const results = quiz.questions.map(({ question }) => {
      const selected = chosen.get(question.id) ?? [];
      const typed = typedOf(question);
      if (typed) {
        const text = typedAnswerOf(selected);
        return {
          questionId: question.id,
          correctKeys: [] as string[],
          ...correctAnswerOf(question),
          isCorrect: typed.spec != null && checkTyped(typed.spec, text),
          explanation: question.explanation,
        };
      }
      const correctKeys = question.options
        .filter((o) => o.isCorrect)
        .map((o) => o.key);
      return {
        questionId: question.id,
        correctKeys,
        isCorrect:
          selected.length === correctKeys.length &&
          selected.every((k) => correctKeys.includes(k)),
        explanation: question.explanation,
      };
    });
    return {
      correct: results.filter((r) => r.isCorrect).length,
      total: results.length,
      results,
    };
  }
}
