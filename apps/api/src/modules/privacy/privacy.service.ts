import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { assertActiveParentOf } from '../family/family-access';
import { learnerDataDeletes } from './learner-data';

/** What a parent must type to erase a child's learning history. */
export const ERASE_CONFIRMATION = 'DELETE';

/**
 * The parent privacy dashboard (DPDP): a parent with an ACTIVE family link can
 * see what Sargow holds about their child, download it, and erase the
 * learning history. The child's private diary is never shown or exported to
 * a parent: it only reports how many pages exist. Withdrawing consent is the
 * family-link revoke (DELETE /family/links/:id), not part of this service.
 */
@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async counts(childId: string) {
    const where = { userId: childId };
    const [
      attempts,
      dailyLogs,
      topicProgress,
      plannerItems,
      bookmarks,
      partner,
      promise,
      diaryPages,
      studyPlans,
    ] = await Promise.all([
      this.prisma.attempt.count({ where }),
      this.prisma.dailyStudyLog.count({ where }),
      this.prisma.userTopicProgress.count({ where }),
      this.prisma.plannerItem.count({ where }),
      this.prisma.bookmark.count({ where }),
      this.prisma.studyPartner.count({ where }),
      this.prisma.studyPromise.count({ where }),
      this.prisma.diaryEntry.count({ where }),
      this.prisma.studyPlan.count({ where }),
    ]);
    return {
      attempts,
      dailyLogs,
      topicProgress,
      plannerItems,
      bookmarks,
      studyPartner: partner > 0,
      studyPromise: promise > 0,
      diaryPages,
      studyPlan: studyPlans > 0,
    };
  }

  async summary(parentId: string, childId: string) {
    await assertActiveParentOf(this.prisma, parentId, childId);
    const [child, link, holds] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: childId },
        select: { displayName: true, parentalConsentAt: true },
      }),
      this.prisma.familyLink.findFirst({
        where: { parentUserId: parentId, studentUserId: childId },
        select: { consentAt: true, consentVersion: true },
      }),
      this.counts(childId),
    ]);
    return {
      child: { displayName: child?.displayName ?? null },
      consent: {
        givenAt: link?.consentAt ?? null,
        version: link?.consentVersion ?? null,
        onRecord: child?.parentalConsentAt != null,
      },
      holds,
      /** Pages exist only as a count: a parent can never read the diary. */
      diaryIsPrivate: true,
    };
  }

  /** Everything except the diary, as one JSON document the parent can save. */
  async export(parentId: string, childId: string) {
    await assertActiveParentOf(this.prisma, parentId, childId);
    const where = { userId: childId };
    const [
      child,
      link,
      streak,
      partner,
      promise,
      logs,
      attempts,
      progress,
      planner,
      mistakes,
      studyPlan,
      questionReports,
      revisionReviews,
      badges,
      writtenAnswers,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: childId },
        select: {
          displayName: true,
          createdAt: true,
          preference: {
            select: {
              birthYear: true,
              preferMalayalam: true,
              district: true,
              leaderboardNickname: true,
              avatar: true,
            },
          },
        },
      }),
      this.prisma.familyLink.findFirst({
        where: { parentUserId: parentId, studentUserId: childId },
        select: { consentAt: true, consentVersion: true },
      }),
      this.prisma.userStreak.findUnique({ where }),
      this.prisma.studyPartner.findUnique({ where }),
      this.prisma.studyPromise.findUnique({ where }),
      this.prisma.dailyStudyLog.findMany({ where, orderBy: { date: 'asc' } }),
      this.prisma.attempt.findMany({
        where,
        orderBy: { startedAt: 'asc' },
        select: {
          id: true,
          type: true,
          status: true,
          startedAt: true,
          submittedAt: true,
          durationSec: true,
          score: true,
          maxScore: true,
          correctCount: true,
          wrongCount: true,
        },
      }),
      this.prisma.userTopicProgress.findMany({ where }),
      this.prisma.plannerItem.findMany({
        where,
        select: { title: true, status: true, scheduledAt: true },
      }),
      this.prisma.mistakeCard.findMany({
        where,
        select: {
          questionId: true,
          stage: true,
          dueOn: true,
          resolvedAt: true,
        },
      }),
      this.prisma.studyPlan.findUnique({
        where,
        select: {
          status: true,
          weekdayHours: true,
          holidayHours: true,
          saturdayHoliday: true,
          restDay: true,
          startsOn: true,
          endsOn: true,
          createdAt: true,
          exam: { select: { name: true } },
          subjects: {
            select: {
              confidence: true,
              examDate: true,
              subject: { select: { name: true } },
            },
          },
          breaks: { select: { kind: true, fromDate: true, toDate: true } },
        },
      }),
      this.prisma.report.findMany({
        where: { reporterId: childId },
        select: {
          questionId: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
        },
      }),
      this.prisma.revisionReview.findMany({
        where,
        select: { cardId: true, stage: true, dueOn: true },
      }),
      this.prisma.userBadge.findMany({
        where,
        select: { code: true, earnedAt: true },
      }),
      // Self-marks only: the answers themselves are the child's own writing.
      this.prisma.writtenAnswer.findMany({
        where,
        select: {
          questionId: true,
          tries: true,
          pointsHit: true,
          pointsTotal: true,
          checkedAt: true,
          updatedAt: true,
        },
      }),
    ]);
    await this.audit.log({
      actorId: parentId,
      action: 'CHILD_DATA_EXPORTED',
      entityType: 'User',
      entityId: childId,
    });
    return {
      exportedAt: new Date().toISOString(),
      child,
      consent: link,
      streak,
      studyPartner: partner,
      studyPromise: promise,
      dailyStudyLogs: logs,
      attempts,
      topicProgress: progress,
      plannerItems: planner,
      mistakeCards: mistakes,
      revisionReviews,
      badges,
      writtenAnswers,
      studyPlan,
      questionReports,
      diary: 'Private to the child; never included.',
      writtenAnswerText:
        'Private to the child; only self-marks are included.',
    };
  }

  /**
   * Erases the child's learning history (progress, attempts, logs, streak,
   * partner, promise, diary, planner, study plan, bookmarks). The account, the family link
   * and the consent record stay. Not reversible, so the caller must send the
   * confirmation word.
   */
  async erase(parentId: string, childId: string, confirm: string) {
    await assertActiveParentOf(this.prisma, parentId, childId);
    if (confirm !== ERASE_CONFIRMATION) {
      throw new BadRequestException({
        code: 'CONFIRMATION_REQUIRED',
        message: `Send confirm: "${ERASE_CONFIRMATION}" to erase.`,
      });
    }
    const before = await this.counts(childId);
    await this.prisma.$transaction(learnerDataDeletes(this.prisma, childId));
    await this.audit.log({
      actorId: parentId,
      action: 'CHILD_DATA_ERASED',
      entityType: 'User',
      entityId: childId,
      before,
    });
    return { erased: before };
  }
}
