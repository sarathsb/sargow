import { BADGES, qualifiedBadges, type BadgeStats } from './badges';
import { BadgesService } from './badges.service';

const zero: BadgeStats = {
  quizzesDone: 0,
  mocksDone: 0,
  longestStreak: 0,
  level: 1,
  masteredTopics: 0,
};

describe('badge rules', () => {
  it('a new learner has none', () => {
    expect(qualifiedBadges(zero)).toEqual([]);
  });

  it('earns at the target, not before', () => {
    expect(qualifiedBadges({ ...zero, longestStreak: 6 })).toEqual([]);
    expect(qualifiedBadges({ ...zero, longestStreak: 7 })).toEqual([
      'streak_7',
    ]);
    expect(qualifiedBadges({ ...zero, quizzesDone: 25 })).toEqual([
      'first_quiz',
      'quiz_25',
    ]);
  });

  it('codes are unique and every badge has both languages', () => {
    expect(new Set(BADGES.map((b) => b.code)).size).toBe(BADGES.length);
    for (const b of BADGES) {
      expect(b.title.en && b.title.ml).toBeTruthy();
      expect(b.description.en && b.description.ml).toBeTruthy();
    }
  });
});

describe('BadgesService.list', () => {
  function build(existing: string[], stats: Partial<BadgeStats>) {
    const s = { ...zero, ...stats };
    const prisma: any = {
      attempt: {
        count: jest
          .fn()
          .mockResolvedValueOnce(s.quizzesDone)
          .mockResolvedValueOnce(s.mocksDone),
      },
      userStreak: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ longestStreak: s.longestStreak }),
      },
      userXp: { findUnique: jest.fn().mockResolvedValue({ level: s.level }) },
      userTopicProgress: {
        count: jest.fn().mockResolvedValue(s.masteredTopics),
      },
      userBadge: {
        findMany: jest.fn().mockResolvedValue(
          existing.map((code) => ({
            code,
            earnedAt: new Date('2026-12-01'),
          })),
        ),
        createMany: jest.fn(),
      },
    };
    return { service: new BadgesService(prisma), prisma };
  }

  it('awards only badges not already held', async () => {
    const { service, prisma } = build(['first_quiz'], { quizzesDone: 30 });
    const res = await service.list('u1');
    expect(res.newlyEarned).toEqual(['quiz_25']);
    expect(prisma.userBadge.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'u1', code: 'quiz_25' }],
      skipDuplicates: true,
    });
    expect(res.earnedCount).toBe(2);
  });

  it('keeps an earned badge after the stat drops, and shows capped progress', async () => {
    const { service, prisma } = build(['streak_7'], { longestStreak: 3 });
    const res = await service.list('u1');
    expect(prisma.userBadge.createMany).not.toHaveBeenCalled();
    const streak7 = res.badges.find((b) => b.code === 'streak_7')!;
    expect(streak7.earnedAt).not.toBeNull();
    const streak30 = res.badges.find((b) => b.code === 'streak_30')!;
    expect(streak30).toMatchObject({ current: 3, target: 30, earnedAt: null });
  });
});
