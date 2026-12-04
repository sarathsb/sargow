import { PlannerItemStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { studyDay, studyDayBounds } from '../progress/learner-tracking';

type Db = Pick<PrismaService, 'dailyStudyLog' | 'plannerItem' | 'attempt'>;

/**
 * Tick plan items from real activity. A chapter the learner touched today (reading, quiz, practice)
 * completes the earliest unfinished study item for it that is due today or earlier, so catching up
 * on a missed chapter counts. Revision items and hand-made planner items are left alone.
 * Returns how many items were completed.
 */
export async function completeFromActivity(
  prisma: Db,
  userId: string,
  now: Date,
): Promise<number> {
  const quizzes = await completeQuizItems(prisma, userId, now);
  return quizzes + (await completeStudyItems(prisma, userId, now));
}

/** A quiz submitted today ticks its earliest unfinished plan task that is due today or earlier. */
async function completeQuizItems(
  prisma: Db,
  userId: string,
  now: Date,
): Promise<number> {
  const { start, end } = studyDayBounds(now);
  const attempts = await prisma.attempt.findMany({
    where: {
      userId,
      quizId: { not: null },
      submittedAt: { gte: start, lt: end },
    },
    select: { quizId: true },
  });
  const quizIds = attempts.flatMap((a) => (a.quizId ? [a.quizId] : []));
  return tickEarliest(
    prisma,
    userId,
    end,
    { relatedType: 'QUIZ', relatedId: { in: quizIds } },
    quizIds,
  );
}

async function completeStudyItems(
  prisma: Db,
  userId: string,
  now: Date,
): Promise<number> {
  const log = await prisma.dailyStudyLog.findUnique({
    where: { userId_date: { userId, date: studyDay(now) } },
    select: { topicIds: true },
  });
  const topicIds = log?.topicIds ?? [];
  return tickEarliest(
    prisma,
    userId,
    studyDayBounds(now).end,
    { revision: false, relatedType: 'TOPIC', relatedId: { in: topicIds } },
    topicIds,
  );
}

async function tickEarliest(
  prisma: Db,
  userId: string,
  end: Date,
  match: Prisma.PlannerItemWhereInput,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const where: Prisma.PlannerItemWhereInput = {
    userId,
    planId: { not: null },
    plan: { status: 'ACTIVE' },
    status: PlannerItemStatus.PENDING,
    ...match,
    scheduledAt: { lt: end },
  };
  const pending = await prisma.plannerItem.findMany({
    where,
    orderBy: { scheduledAt: 'asc' },
    select: { id: true, relatedId: true },
  });
  const earliest = new Map<string, string>();
  for (const p of pending) {
    if (p.relatedId && !earliest.has(p.relatedId))
      earliest.set(p.relatedId, p.id);
  }
  if (earliest.size === 0) return 0;
  const res = await prisma.plannerItem.updateMany({
    where: { id: { in: [...earliest.values()] }, userId },
    data: { status: PlannerItemStatus.DONE },
  });
  return res.count;
}
