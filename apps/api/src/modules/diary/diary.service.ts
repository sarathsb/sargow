import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { studyDay } from '../progress/learner-tracking';

export const DIARY_TEXT_MAX = 300;
/** The days a page can be written or changed: today and yesterday (IST). */
export const DIARY_EDITABLE_DAYS = 2;

export type DiaryPage = {
  date: string;
  learned: string | null;
  hard: string | null;
  good: string | null;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

const clean = (v: string | null | undefined) => {
  const t = (v ?? '').normalize('NFC').trim();
  return t.length ? t : null;
};

/**
 * The learner's private diary: three short prompts a day (what I learned, what
 * was hard, one good thing). Every method takes the caller's own user id and
 * reads only their rows; no parent or teacher route reaches this service.
 */
@Injectable()
export class DiaryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, limit = 30): Promise<DiaryPage[]> {
    const rows = await this.prisma.diaryEntry.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
    });
    return rows.map((r) => ({
      date: iso(r.date),
      learned: r.learned,
      hard: r.hard,
      good: r.good,
    }));
  }

  /** Writes or changes one page. Only today and yesterday; at least one prompt filled. */
  async save(
    userId: string,
    date: string,
    dto: { learned?: string; hard?: string; good?: string },
    now: Date = new Date(),
  ): Promise<DiaryPage> {
    const today = studyDay(now);
    const day = new Date(`${date}T00:00:00.000Z`);
    const ageDays = Math.round((today.getTime() - day.getTime()) / 86_400_000);
    if (Number.isNaN(day.getTime()) || iso(day) !== date) {
      throw new BadRequestException({
        code: 'DIARY_DATE',
        message: 'Bad date.',
      });
    }
    if (ageDays < 0 || ageDays >= DIARY_EDITABLE_DAYS) {
      throw new BadRequestException({
        code: 'DIARY_DATE',
        message: 'You can write today or yesterday only.',
      });
    }
    const page = {
      learned: clean(dto.learned),
      hard: clean(dto.hard),
      good: clean(dto.good),
    };
    for (const v of Object.values(page)) {
      if (v !== null && [...v].length > DIARY_TEXT_MAX) {
        throw new BadRequestException({
          code: 'DIARY_TOO_LONG',
          message: `Keep each answer under ${DIARY_TEXT_MAX} letters.`,
        });
      }
    }
    if (!page.learned && !page.hard && !page.good) {
      throw new BadRequestException({
        code: 'DIARY_EMPTY',
        message: 'Write at least one answer.',
      });
    }
    await this.prisma.diaryEntry.upsert({
      where: { userId_date: { userId, date: day } },
      create: { userId, date: day, ...page },
      update: page,
    });
    return { date, ...page };
  }

  /** Deletes one page of the caller's own diary. */
  async remove(userId: string, date: string): Promise<void> {
    await this.prisma.diaryEntry.deleteMany({
      where: { userId, date: new Date(`${date}T00:00:00.000Z`) },
    });
  }
}
