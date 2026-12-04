import { Injectable } from '@nestjs/common';
import {
  ContentStatus,
  PlannerItemStatus,
  QuestionStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  COACH_NOTE,
  FINAL_NOTE,
  finalPlanDays,
  focusTopics,
  forgottenTopics,
  subjectStrength,
  TopicStat,
  weekCompare,
  weekPlanDays,
} from './coach';
import { studyDay, studyDayBounds } from './learner-tracking';

const DAY_MS = 86_400_000;
/** 6 pm IST, counted from the IST midnight. */
const TASK_TIME_MS = 18 * 60 * 60 * 1000;

const label = (value: unknown, key: 'en' | 'ml') => {
  const map = (value ?? {}) as { en?: string; ml?: string };
  return map[key] || map.en || map.ml || '';
};

@Injectable()
export class CoachService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string, now = new Date()) {
    const since = new Date(studyDay(now).getTime() - 13 * DAY_MS);
    const [stats, logs] = await Promise.all([
      this.stats(userId, now),
      this.prisma.dailyStudyLog.findMany({
        where: { userId, date: { gte: since } },
        select: {
          date: true,
          activeSeconds: true,
          questionsAnswered: true,
          correctCount: true,
        },
      }),
    ]);
    const subjectIds = [...new Set(stats.map((s) => s.subjectId))];
    const totals = await this.prisma.topic.groupBy({
      by: ['subjectId'],
      where: {
        subjectId: { in: subjectIds },
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      _count: { _all: true },
    });
    return {
      focus: focusTopics(stats, now),
      forgotten: forgottenTopics(stats, now),
      subjects: subjectStrength(
        stats,
        new Map(totals.map((t) => [t.subjectId, t._count._all])),
      ),
      week: weekCompare(logs, now),
    };
  }

  /** Puts one 30-minute task a day on the planner for the next 7 days. */
  async makeWeekPlan(userId: string, now = new Date()) {
    const topics = weekPlanDays(
      focusTopics(await this.stats(userId, now), now, 7),
    );
    if (!topics.length) return { added: 0 };
    const today = studyDayBounds(now).start;
    const mine = { userId, planId: null, notes: COACH_NOTE };
    return this.prisma.$transaction(async (tx) => {
      await tx.plannerItem.deleteMany({
        where: {
          ...mine,
          status: PlannerItemStatus.PENDING,
          scheduledAt: { gte: today },
        },
      });
      // What is left from today on was finished: that day is already done.
      const kept = await tx.plannerItem.findMany({
        where: { ...mine, scheduledAt: { gte: today } },
        select: { scheduledAt: true },
      });
      const taken = new Set(
        kept.map((k) => studyDay(k.scheduledAt!).getTime()),
      );
      const rows = topics.flatMap((t, i) => {
        const scheduledAt = new Date(
          today.getTime() + i * DAY_MS + TASK_TIME_MS,
        );
        if (taken.has(studyDay(scheduledAt).getTime())) return [];
        return [
          {
            ...mine,
            title: `Fix: ${label(t.name, 'en')}`,
            titleMl: `പരിഹരിക്കുക: ${label(t.name, 'ml')}`,
            scheduledAt,
            relatedType: 'TOPIC',
            relatedId: t.topicId,
            durationMin: 30,
          },
        ];
      });
      await tx.plannerItem.createMany({ data: rows });
      return { added: rows.length };
    });
  }

  /** 30 days of revision for one track, replacing the unfinished ones. */
  async makeFinalPlan(userId: string, trackSlug: string, now = new Date()) {
    const topics = await this.prisma.topic.findMany({
      where: {
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        subject: { exam: { slug: trackSlug } },
      },
      orderBy: [{ subject: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
      select: { id: true, name: true },
    });
    if (!topics.length) return { added: 0 };
    const ids = topics.map((t) => t.id);
    const [stats, asked] = await Promise.all([
      this.stats(userId, now),
      this.prisma.question.groupBy({
        by: ['topicId'],
        where: {
          topicId: { in: ids },
          year: { not: null },
          status: QuestionStatus.PUBLISHED,
          deletedAt: null,
        },
        _count: { _all: true },
      }),
    ]);
    const days = finalPlanDays(
      ids,
      focusTopics(stats, now, stats.length).map((f) => f.topicId),
      [...asked]
        .sort((a, b) => b._count._all - a._count._all)
        .map((a) => a.topicId!),
    );
    const names = new Map(topics.map((t) => [t.id, t.name]));
    const today = studyDayBounds(now).start;
    const mine = { userId, planId: null, notes: FINAL_NOTE };
    const rows = days.map((day, i) => ({
      ...mine,
      scheduledAt: new Date(today.getTime() + i * DAY_MS + TASK_TIME_MS),
      ...(day.paper
        ? {
            title: 'Write one full paper',
            titleMl: 'ഒരു മുഴുവൻ പേപ്പർ എഴുതൂ',
            durationMin: 90,
          }
        : {
            title: `Revise: ${label(names.get(day.topicId), 'en')}`,
            titleMl: `ആവർത്തിക്കൂ: ${label(names.get(day.topicId), 'ml')}`,
            relatedType: 'TOPIC',
            relatedId: day.topicId,
            durationMin: 45,
          }),
    }));
    return this.prisma.$transaction(async (tx) => {
      await tx.plannerItem.deleteMany({
        where: {
          ...mine,
          status: PlannerItemStatus.PENDING,
          scheduledAt: { gte: today },
        },
      });
      // A day with a finished task is already done.
      const kept = await tx.plannerItem.findMany({
        where: { ...mine, scheduledAt: { gte: today } },
        select: { scheduledAt: true },
      });
      const taken = new Set(
        kept.map((k) => studyDay(k.scheduledAt!).getTime()),
      );
      const data = rows.filter(
        (r) => !taken.has(studyDay(r.scheduledAt).getTime()),
      );
      await tx.plannerItem.createMany({ data });
      return { added: data.length };
    });
  }

  /** One row per published chapter the learner has practised or got wrong. */
  private async stats(userId: string, now: Date): Promise<TopicStat[]> {
    const [progress, cards] = await Promise.all([
      this.prisma.userTopicProgress.findMany({
        where: { userId },
        select: {
          topicId: true,
          questionsAttempted: true,
          correctCount: true,
          lastPracticedAt: true,
        },
      }),
      this.prisma.mistakeCard.findMany({
        where: {
          userId,
          resolvedAt: null,
          dueOn: { lte: studyDay(now) },
          question: {
            status: QuestionStatus.PUBLISHED,
            deletedAt: null,
            topicId: { not: null },
          },
        },
        select: { question: { select: { topicId: true } } },
      }),
    ]);
    const due = new Map<string, number>();
    for (const c of cards) {
      const id = c.question.topicId!;
      due.set(id, (due.get(id) ?? 0) + 1);
    }
    const byTopic = new Map(progress.map((p) => [p.topicId, p]));
    const ids = [...new Set([...byTopic.keys(), ...due.keys()])];
    if (!ids.length) return [];
    const topics = await this.prisma.topic.findMany({
      where: {
        id: { in: ids },
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        subjectId: true,
        subject: { select: { name: true, exam: { select: { slug: true } } } },
      },
    });
    return topics.map((t) => {
      const p = byTopic.get(t.id);
      return {
        topicId: t.id,
        subjectId: t.subjectId,
        name: t.name,
        subjectName: t.subject.name,
        trackSlug: t.subject.exam.slug,
        attempted: p?.questionsAttempted ?? 0,
        correct: p?.correctCount ?? 0,
        mistakesDue: due.get(t.id) ?? 0,
        lastPractisedAt: p?.lastPracticedAt ?? null,
      };
    });
  }
}
