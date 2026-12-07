import type { Prisma } from '@prisma/client';

/** A learner's own history. Used by the parent's erase and by account removal. */
export function learnerDataDeletes(
  db: Prisma.TransactionClient,
  userId: string,
): Prisma.PrismaPromise<unknown>[] {
  const where = { userId };
  return [
    db.attempt.deleteMany({ where }),
    db.dailyStudyLog.deleteMany({ where }),
    db.userTopicProgress.deleteMany({ where }),
    db.plannerItem.deleteMany({ where }),
    // Cascades to the plan's subjects, ratings, exam dates and days off.
    db.studyPlan.deleteMany({ where }),
    db.bookmark.deleteMany({ where }),
    db.studyPartner.deleteMany({ where }),
    db.studyPromise.deleteMany({ where }),
    db.diaryEntry.deleteMany({ where }),
    db.userStreak.deleteMany({ where }),
    db.mistakeCard.deleteMany({ where }),
    db.revisionReview.deleteMany({ where }),
    db.userBadge.deleteMany({ where }),
    db.writtenAnswer.deleteMany({ where }),
    db.offlinePack.deleteMany({ where }),
    db.report.deleteMany({ where: { reporterId: userId } }),
  ];
}
