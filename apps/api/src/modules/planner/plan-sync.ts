import { PlannerItemStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { COACH_NOTE, FINAL_NOTE } from '../progress/coach';
import { studyDay, studyDayBounds } from '../progress/learner-tracking';

type Db = Pick<
  PrismaService,
  'dailyStudyLog' | 'plannerItem' | 'attempt' | 'userTopicProgress'
>;

/**
 * Tick plan items from real activity. A chapter the learner touched today (reading, quiz, practice)
 * completes the earliest unfinished study item for it that is due today or earlier, so catching up
 * on a missed chapter counts. Revision items and hand-made planner items are left alone.
 * The study coach's own tasks are ticked the same way.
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
  const planned = await tickEarliest(
    prisma,
    userId,
    studyDayBounds(now).end,
    { revision: false, relatedType: 'TOPIC', relatedId: { in: topicIds } },
    topicIds,
  );
  return planned + (await completeCoachItems(prisma, userId, now, topicIds));
}

/**
 * The day's log has no times, so a coach task made today needs a quiz taken
 * after it: earlier study is what put the chapter on the list.
 */
async function completeCoachItems(
  prisma: Db,
  userId: string,
  now: Date,
  topicIds: string[],
): Promise<number> {
  if (topicIds.length === 0) return 0;
  const { start, end } = studyDayBounds(now);
  const pending = await prisma.plannerItem.findMany({
    where: {
      userId,
      planId: null,
      notes: { in: [COACH_NOTE, FINAL_NOTE] },
      status: PlannerItemStatus.PENDING,
      relatedType: 'TOPIC',
      relatedId: { in: topicIds },
      scheduledAt: { lt: end },
    },
    orderBy: { scheduledAt: 'asc' },
    select: { id: true, relatedId: true, createdAt: true },
  });
  if (pending.length === 0) return 0;
  const madeToday = pending.filter((p) => p.createdAt >= start);
  const practised = new Map<string, Date | null>();
  if (madeToday.length > 0) {
    const rows = await prisma.userTopicProgress.findMany({
      where: { userId, topicId: { in: madeToday.map((p) => p.relatedId!) } },
      select: { topicId: true, lastPracticedAt: true },
    });
    for (const r of rows) practised.set(r.topicId, r.lastPracticedAt);
  }
  const earliest = new Map<string, string>();
  for (const p of pending) {
    const topic = p.relatedId!;
    const last = practised.get(topic);
    const studied = p.createdAt < start || (!!last && last > p.createdAt);
    if (studied && !earliest.has(topic)) earliest.set(topic, p.id);
  }
  if (earliest.size === 0) return 0;
  const res = await prisma.plannerItem.updateMany({
    where: { id: { in: [...earliest.values()] }, userId },
    data: { status: PlannerItemStatus.DONE },
  });
  return res.count;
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
