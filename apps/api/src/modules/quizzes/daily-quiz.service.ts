import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ContentStatus, Prisma, QuestionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { indiaToday } from './quizzes.service';
import { QUIZZABLE } from '../written/written-spec';

const SIZE = 10;
const REPEAT_DAYS = 14;

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Fills each exam's daily quiz from published questions. An editor's quiz for the day wins. */
@Injectable()
export class DailyQuizService {
  private readonly logger = new Logger(DailyQuizService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Hourly and idempotent, so a restart or deploy after midnight still gets today's quiz. */
  @Cron('5 * * * *', { timeZone: 'Asia/Kolkata' })
  async cron() {
    if (process.env.DAILY_QUIZ_CRON_ENABLED === 'false') return;
    try {
      const { created } = await this.createFor();
      if (created) this.logger.log(`Created ${created} daily quizzes`);
    } catch (error) {
      this.logger.error(`Daily quiz job failed: ${(error as Error).message}`);
    }
  }

  async createFor(now = new Date()) {
    const day = indiaToday(now);
    const date = day.toISOString().slice(0, 10);
    const since = new Date(day.getTime() - REPEAT_DAYS * 86_400_000);
    const exams = await this.prisma.exam.findMany({
      where: { status: ContentStatus.PUBLISHED, deletedAt: null },
      select: { id: true, name: true },
    });
    let created = 0;
    for (const exam of exams) {
      const existing = await this.prisma.quiz.findFirst({
        where: {
          examId: exam.id,
          organizationId: null,
          isDaily: true,
          dailyDate: day,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (existing) continue;
      const pool = await this.prisma.question.findMany({
        where: {
          examId: exam.id,
          status: QuestionStatus.PUBLISHED,
          deletedAt: null,
          isPremium: false,
          ...QUIZZABLE,
        },
        select: { id: true },
      });
      if (pool.length < SIZE) continue;
      const used = new Set(
        (
          await this.prisma.quizQuestion.findMany({
            where: {
              quiz: {
                examId: exam.id,
                isDaily: true,
                dailyDate: { gte: since, lt: day },
              },
            },
            select: { questionId: true },
          })
        ).map((q) => q.questionId),
      );
      const fresh = shuffle(pool.filter((q) => !used.has(q.id)));
      const picked = [
        ...fresh,
        ...shuffle(pool.filter((q) => used.has(q.id))),
      ].slice(0, SIZE);
      const name = (exam.name as { en?: string }).en ?? '';
      try {
        await this.prisma.quiz.create({
          data: {
            examId: exam.id,
            slug: `daily-${exam.id}-${date}`,
            title: { en: `Daily 10: ${name}`, ml: `ഇന്നത്തെ 10: ${name}` },
            quizType: 'DAILY',
            status: ContentStatus.PUBLISHED,
            publishedAt: now,
            isDaily: true,
            dailyDate: day,
            totalMarks: SIZE,
            questions: {
              create: picked.map((q, i) => ({
                questionId: q.id,
                sortOrder: i + 1,
                marks: 1,
              })),
            },
          },
        });
        created += 1;
      } catch (error) {
        // Another server instance made it first.
        if (!(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ))
          throw error;
      }
    }
    return { created };
  }
}
