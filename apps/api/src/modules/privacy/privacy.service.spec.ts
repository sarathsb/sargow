import { NotFoundException } from '@nestjs/common';
import { ERASE_CONFIRMATION, PrivacyService } from './privacy.service';

const PARENT = 'p1';
const CHILD = 'c1';

function setup(linked = true) {
  const counts = {
    attempt: 4,
    dailyStudyLog: 3,
    userTopicProgress: 2,
    plannerItem: 1,
    bookmark: 0,
    studyPartner: 1,
    studyPromise: 0,
    diaryEntry: 5,
    studyPlan: 1,
  };
  const model = (n: number) => ({
    count: jest.fn().mockResolvedValue(n),
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue(null),
    deleteMany: jest.fn().mockResolvedValue({ count: n }),
  });
  const prisma = {
    familyLink: {
      findFirst: jest.fn().mockImplementation(({ where }) =>
        Promise.resolve(
          linked &&
            where.parentUserId === PARENT &&
            where.studentUserId === CHILD
            ? {
                id: 'l1',
                consentAt: new Date('2026-11-01T00:00:00.000Z'),
                consentVersion: 'v1',
              }
            : null,
        ),
      ),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({
        displayName: 'Anu',
        parentalConsentAt: new Date(),
        preference: { birthYear: 2014 },
      }),
    },
    attempt: model(counts.attempt),
    dailyStudyLog: model(counts.dailyStudyLog),
    userTopicProgress: model(counts.userTopicProgress),
    plannerItem: model(counts.plannerItem),
    bookmark: model(counts.bookmark),
    studyPartner: model(counts.studyPartner),
    studyPromise: model(counts.studyPromise),
    diaryEntry: model(counts.diaryEntry),
    userStreak: model(1),
    mistakeCard: model(1),
    revisionReview: model(1),
    userBadge: model(1),
    leagueEntry: model(1),
    certificate: model(1),
    referralCode: model(1),
    referral: model(1),
    userLeague: model(1),
    battle: model(1),
    writtenAnswer: model(1),
    offlinePack: model(1),
    studyPlan: model(counts.studyPlan),
    report: model(2),
    $transaction: jest
      .fn()
      .mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  return {
    service: new PrivacyService(prisma as never, audit as never),
    prisma,
    audit,
  };
}

describe('PrivacyService', () => {
  it('shows a parent what is held, with consent, and the diary only as a count', async () => {
    const { service } = setup();
    const s = await service.summary(PARENT, CHILD);
    expect(s.child.displayName).toBe('Anu');
    expect(s.consent).toMatchObject({ version: 'v1', onRecord: true });
    expect(s.holds).toMatchObject({
      attempts: 4,
      dailyLogs: 3,
      diaryPages: 5,
      studyPartner: true,
      studyPromise: false,
      studyPlan: true,
    });
    expect(s.diaryIsPrivate).toBe(true);
    expect(JSON.stringify(s)).not.toContain('learned');
  });

  it('a parent without an ACTIVE link gets 404 on every route and nothing is read', async () => {
    const { service, prisma } = setup(false);
    await expect(service.summary(PARENT, CHILD)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.export(PARENT, CHILD)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.erase(PARENT, CHILD, ERASE_CONFIRMATION),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.attempt.count).not.toHaveBeenCalled();
    expect(prisma.attempt.deleteMany).not.toHaveBeenCalled();
  });

  it('another parent cannot use this link', async () => {
    const { service } = setup();
    await expect(service.summary('someone-else', CHILD)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('exports the learning data, audits it, and leaves the diary out', async () => {
    const { service, prisma, audit } = setup();
    const out = await service.export(PARENT, CHILD);
    expect(out.diary).toMatch(/Private/);
    expect(prisma.diaryEntry.findMany).not.toHaveBeenCalled();
    expect(Object.keys(out)).toEqual(
      expect.arrayContaining([
        'child',
        'consent',
        'dailyStudyLogs',
        'attempts',
        'topicProgress',
        'plannerItems',
        'studyPlan',
      ]),
    );
    expect(prisma.studyPlan.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: CHILD } }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: PARENT,
        action: 'CHILD_DATA_EXPORTED',
        entityId: CHILD,
      }),
    );
  });

  it('erase needs the confirmation word and deletes nothing without it', async () => {
    const { service, prisma } = setup();
    await expect(service.erase(PARENT, CHILD, 'yes')).rejects.toMatchObject({
      response: { code: 'CONFIRMATION_REQUIRED' },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.attempt.deleteMany).not.toHaveBeenCalled();
  });

  it('exports and erases the reports the child sent', async () => {
    const { service, prisma } = setup();
    const out = await service.export(PARENT, CHILD);
    expect(out).toHaveProperty('questionReports', []);
    expect(prisma.report.findMany).toHaveBeenCalledWith({
      where: { reporterId: CHILD },
      select: {
        questionId: true,
        reason: true,
        details: true,
        status: true,
        createdAt: true,
      },
    });
    await service.erase(PARENT, CHILD, ERASE_CONFIRMATION);
    expect(prisma.report.deleteMany).toHaveBeenCalledWith({
      where: { reporterId: CHILD },
    });
  });

  it("erases only that child's learning data, audits it, keeps the account and link", async () => {
    const { service, prisma, audit } = setup();
    const res = await service.erase(PARENT, CHILD, ERASE_CONFIRMATION);
    expect(res.erased).toMatchObject({ attempts: 4, diaryPages: 5 });
    for (const m of [
      prisma.attempt,
      prisma.dailyStudyLog,
      prisma.userTopicProgress,
      prisma.plannerItem,
      prisma.bookmark,
      prisma.studyPartner,
      prisma.studyPromise,
      prisma.diaryEntry,
      prisma.userStreak,
      prisma.mistakeCard,
      prisma.revisionReview,
      prisma.userBadge,
      prisma.leagueEntry,
      prisma.userLeague,
      prisma.certificate,
      prisma.referralCode,
      prisma.writtenAnswer,
      prisma.offlinePack,
      prisma.studyPlan,
    ]) {
      expect(m.deleteMany).toHaveBeenCalledWith({ where: { userId: CHILD } });
    }
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CHILD_DATA_ERASED', entityId: CHILD }),
    );
  });
});
