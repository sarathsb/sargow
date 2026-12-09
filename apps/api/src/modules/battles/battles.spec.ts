import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { BattlesService, settleBattleForQuiz } from './battles.service';
import {
  battleState,
  decideWinner,
  generateBattleCode,
  xpFor,
} from './battles';

describe('battle rules', () => {
  it('higher score wins, then faster, then draw', () => {
    expect(
      decideWinner({ score: 8, timeSec: 90 }, { score: 7, timeSec: 10 }),
    ).toBe('A');
    expect(
      decideWinner({ score: 7, timeSec: 90 }, { score: 7, timeSec: 60 }),
    ).toBe('B');
    expect(
      decideWinner({ score: 7, timeSec: 60 }, { score: 7, timeSec: 60 }),
    ).toBe('DRAW');
  });
  it('pays more for a win than a loss', () => {
    expect(xpFor('WIN')).toBeGreaterThan(xpFor('DRAW'));
    expect(xpFor('DRAW')).toBeGreaterThan(xpFor('LOSE'));
    expect(xpFor('LOSE')).toBeGreaterThan(0);
  });
  it('codes are 6 characters without look-alikes', () => {
    for (let i = 0; i < 50; i += 1)
      expect(generateBattleCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
  it('state follows opponent, expiry and results', () => {
    const future = new Date(Date.now() + 1e6);
    const past = new Date(Date.now() - 1e6);
    expect(
      battleState({ opponentId: null, expiresAt: future, bothDone: false }),
    ).toBe('WAITING');
    expect(
      battleState({ opponentId: 'x', expiresAt: future, bothDone: false }),
    ).toBe('ACTIVE');
    expect(
      battleState({ opponentId: 'x', expiresAt: past, bothDone: false }),
    ).toBe('EXPIRED');
    expect(
      battleState({ opponentId: 'x', expiresAt: past, bothDone: true }),
    ).toBe('DONE');
  });
});

function fake(opts: { pool?: number } = {}) {
  const battles: any[] = [];
  const attempts: any[] = [];
  const xp: Record<string, number> = {};
  const userXp = {
    upsert: async ({ where, create, update }: any) => {
      xp[where.userId] =
        (xp[where.userId] ?? 0) + (update.totalXp?.increment ?? create.totalXp);
      return { totalXp: xp[where.userId], level: 1 };
    },
    update: async () => ({}),
  };
  const prisma: any = {
    battle: {
      count: async ({ where }: any) =>
        battles.filter(
          (b) =>
            b.challengerId === where.challengerId && b.xpAwardedAt === null,
        ).length,
      create: async ({ data }: any) => {
        const row = {
          id: `b${battles.length + 1}`,
          quizId: `q${battles.length + 1}`,
          opponentId: null,
          xpAwardedAt: null,
          createdAt: new Date(),
          ...data,
          challengerId: data.challenger.connect.id,
        };
        battles.push(row);
        return row;
      },
      findUnique: async ({ where }: any) =>
        battles.find((b) =>
          where.code
            ? b.code === where.code
            : where.quizId
              ? b.quizId === where.quizId
              : b.id === where.id,
        ) ?? null,
      findUniqueOrThrow: async ({ where }: any) =>
        battles.find((b) => b.id === where.id),
      findFirst: async ({ where }: any) => {
        const mine = where.OR.map((o: any) => o.challengerId ?? o.opponentId);
        const b = battles.find(
          (x) =>
            x.id === where.id &&
            (mine.includes(x.challengerId) || mine.includes(x.opponentId)),
        );
        return b
          ? {
              ...b,
              challenger: { displayName: 'Chal', preference: null },
              opponent: b.opponentId
                ? { displayName: 'Opp', preference: null }
                : null,
            }
          : null;
      },
      findMany: async () => battles,
      updateMany: async ({ where, data }: any) => {
        const b = battles.find(
          (x) =>
            x.id === where.id &&
            (where.opponentId === null ? x.opponentId === null : true) &&
            (where.xpAwardedAt === null ? x.xpAwardedAt === null : true),
        );
        if (!b) return { count: 0 };
        Object.assign(b, data);
        return { count: 1 };
      },
    },
    attempt: {
      findFirst: async ({ where }: any) =>
        attempts.find(
          (a) => a.quizId === where.quizId && a.userId === where.userId,
        ) ?? null,
    },
    exam: { findFirst: async () => ({ id: 'e1', name: { en: 'LP' } }) },
    question: {
      findMany: async () =>
        Array.from({ length: opts.pool ?? 20 }, (_, i) => ({ id: `qq${i}` })),
    },
    userXp,
    leagueEntry: { updateMany: async () => ({ count: 1 }) },
  };
  prisma.$transaction = async (fn: any) => fn(prisma);
  return { prisma, battles, attempts, xp };
}

const submit = (
  attempts: any[],
  quizId: string,
  userId: string,
  score: number,
  timeTakenSec: number,
) => attempts.push({ quizId, userId, score, metadata: { timeTakenSec } });

describe('BattlesService', () => {
  it('creates a battle with a code and a waiting state', async () => {
    const { prisma } = fake();
    const view = await new BattlesService(prisma).create('A', 'e1');
    expect(view.state).toBe('WAITING');
    expect(view.code).toMatch(/^[A-Z2-9]{6}$/);
  });

  it('refuses when the exam has too few questions', async () => {
    const { prisma } = fake({ pool: 5 });
    await expect(
      new BattlesService(prisma).create('A', 'e1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('caps open battles', async () => {
    const { prisma } = fake();
    const s = new BattlesService(prisma);
    for (let i = 0; i < 5; i += 1) await s.create('A', 'e1');
    await expect(s.create('A', 'e1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets one other player join, not the owner, not a third', async () => {
    const { prisma } = fake();
    const s = new BattlesService(prisma);
    const { code } = await s.create('A', 'e1');
    await expect(s.join('A', code!)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const joined = await s.join('B', code!.toLowerCase());
    expect(joined.state).toBe('ACTIVE');
    expect(joined.code).toBeNull();
    await expect(s.join('C', code!)).rejects.toBeInstanceOf(ConflictException);
  });

  it('hides battles from outsiders', async () => {
    const { prisma, battles } = fake();
    const s = new BattlesService(prisma);
    await s.create('A', 'e1');
    await expect(s.get('Z', battles[0].id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('hides the other score until both finish, then pays XP exactly once', async () => {
    const { prisma, battles, attempts, xp } = fake();
    const s = new BattlesService(prisma);
    const { code } = await s.create('A', 'e1');
    await s.join('B', code!);
    const quizId = battles[0].quizId;
    submit(attempts, quizId, 'A', 8, 100);
    let a = await s.get('A', battles[0].id);
    expect(a.myDone).toBe(true);
    expect(a.theirScore).toBeNull();
    expect(a.result).toBeNull();
    submit(attempts, quizId, 'B', 6, 90);
    a = await s.get('A', battles[0].id);
    expect(a).toMatchObject({
      state: 'DONE',
      result: 'WIN',
      theirScore: 6,
      xpEarned: 20,
    });
    const b = await s.get('B', battles[0].id);
    expect(b).toMatchObject({ result: 'LOSE', xpEarned: 10 });
    await settleBattleForQuiz(prisma, quizId);
    await settleBattleForQuiz(prisma, quizId);
    expect(xp).toEqual({ A: 20, B: 10 });
  });

  it('a draw pays both the draw XP', async () => {
    const { prisma, battles, attempts, xp } = fake();
    const s = new BattlesService(prisma);
    const { code } = await s.create('A', 'e1');
    await s.join('B', code!);
    submit(attempts, battles[0].quizId, 'A', 5, 60);
    submit(attempts, battles[0].quizId, 'B', 5, 60);
    await settleBattleForQuiz(prisma, battles[0].quizId);
    expect(xp).toEqual({ A: 15, B: 15 });
  });
});
