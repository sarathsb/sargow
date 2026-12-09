import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttemptStatus,
  ContentStatus,
  Prisma,
  QuestionStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { publicAvatar, publicName } from '../leaderboards/leaderboards.service';
import { awardXp } from '../progress/levels';
import { recordLeagueXp } from '../leagues/league-xp';
import { QUIZZABLE } from '../written/written-spec';
import {
  BATTLE_DURATION_SEC,
  BATTLE_HOURS,
  BATTLE_SIZE,
  MAX_OPEN_BATTLES,
  battleState,
  decideWinner,
  generateBattleCode,
  xpFor,
} from './battles';

const DONE = [AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED];

const NAME_SELECT = {
  displayName: true,
  preference: {
    select: { birthYear: true, leaderboardNickname: true, avatar: true },
  },
} satisfies Prisma.UserSelect;

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

type Db = Pick<PrismaService, '$transaction' | 'battle' | 'attempt'>;

async function finishedSide(db: Db, quizId: string, userId: string | null) {
  if (!userId) return null;
  const a = await db.attempt.findFirst({
    where: { quizId, userId, status: { in: DONE } },
    orderBy: { submittedAt: 'asc' },
    select: { score: true, metadata: true },
  });
  if (!a) return null;
  const meta = (a.metadata ?? {}) as { timeTakenSec?: number };
  return { score: Number(a.score ?? 0), timeSec: meta.timeTakenSec ?? 0 };
}

/**
 * Pays the battle XP once, when both players have finished. Safe to call after
 * every battle submit and from reads: the claim on xpAwardedAt makes it
 * happen at most once. Never throws into the caller's quiz result.
 */
export async function settleBattleForQuiz(
  prisma: PrismaService,
  quizId: string,
) {
  const battle = await prisma.battle.findUnique({ where: { quizId } });
  if (!battle?.opponentId || battle.xpAwardedAt) return;
  const [a, b] = await Promise.all([
    finishedSide(prisma, quizId, battle.challengerId),
    finishedSide(prisma, quizId, battle.opponentId),
  ]);
  if (!a || !b) return;
  const w = decideWinner(a, b);
  const gains: [string, number][] = [
    [
      battle.challengerId,
      xpFor(w === 'A' ? 'WIN' : w === 'B' ? 'LOSE' : 'DRAW'),
    ],
    [battle.opponentId, xpFor(w === 'B' ? 'WIN' : w === 'A' ? 'LOSE' : 'DRAW')],
  ];
  const paid = await prisma.$transaction(async (tx) => {
    const claim = await tx.battle.updateMany({
      where: { id: battle.id, xpAwardedAt: null },
      data: { xpAwardedAt: new Date() },
    });
    if (claim.count === 0) return false;
    for (const [userId, gain] of gains) await awardXp(tx, userId, gain);
    return true;
  });
  if (paid) {
    for (const [userId, gain] of gains) {
      await recordLeagueXp(prisma, userId, gain).catch(() => undefined);
    }
  }
}

/** Asynchronous 1v1 quiz battles: same 10 questions, join by code, best score wins. */
@Injectable()
export class BattlesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, examId: string) {
    const open = await this.prisma.battle.count({
      where: {
        challengerId: userId,
        expiresAt: { gt: new Date() },
        xpAwardedAt: null,
      },
    });
    if (open >= MAX_OPEN_BATTLES) {
      throw new ConflictException({
        code: 'TOO_MANY_BATTLES',
        message: 'Finish or wait for your open battles first',
      });
    }
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, status: ContentStatus.PUBLISHED, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!exam) throw new NotFoundException('Exam not found');
    const pool = await this.prisma.question.findMany({
      where: {
        examId,
        status: QuestionStatus.PUBLISHED,
        deletedAt: null,
        isPremium: false,
        ...QUIZZABLE,
      },
      select: { id: true },
    });
    if (pool.length < BATTLE_SIZE) {
      throw new BadRequestException({
        code: 'NOT_ENOUGH_QUESTIONS',
        message: 'Not enough questions for a battle in this exam yet',
      });
    }
    const picked = shuffle(pool).slice(0, BATTLE_SIZE);
    const expiresAt = new Date(Date.now() + BATTLE_HOURS * 3_600_000);
    const name = (exam.name as { en?: string }).en ?? '';
    for (let tries = 0; tries < 5; tries += 1) {
      const code = generateBattleCode();
      try {
        const battle = await this.prisma.battle.create({
          data: {
            code,
            challenger: { connect: { id: userId } },
            expiresAt,
            quiz: {
              create: {
                examId,
                slug: `battle-${code.toLowerCase()}-${Date.now().toString(36)}`,
                title: { en: `Battle: ${name}`, ml: `ബാറ്റിൽ: ${name}` },
                quizType: 'BATTLE',
                status: ContentStatus.PUBLISHED,
                publishedAt: new Date(),
                totalMarks: BATTLE_SIZE,
                durationSec: BATTLE_DURATION_SEC,
                maxAttempts: 1,
                closesAt: expiresAt,
                questions: {
                  create: picked.map((q, i) => ({
                    questionId: q.id,
                    sortOrder: i + 1,
                    marks: 1,
                  })),
                },
              },
            },
          },
          select: { id: true },
        });
        return this.get(userId, battle.id);
      } catch (error) {
        // Two battles drew the same code: draw another.
        if (!(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ))
          throw error;
      }
    }
    throw new ConflictException('Could not make a battle code, try again');
  }

  /** Joins a battle by its code. Joining your own battle or a full one is refused. */
  async join(userId: string, rawCode: string) {
    const code = rawCode.trim().toUpperCase();
    const battle = await this.prisma.battle.findUnique({ where: { code } });
    if (!battle || battle.expiresAt <= new Date()) {
      throw new NotFoundException({
        code: 'BATTLE_NOT_FOUND',
        message: 'No open battle with that code',
      });
    }
    if (battle.challengerId === userId) {
      throw new BadRequestException({
        code: 'OWN_BATTLE',
        message: 'You cannot join your own battle',
      });
    }
    if (battle.opponentId === userId) return this.get(userId, battle.id);
    const claim = await this.prisma.battle.updateMany({
      where: { id: battle.id, opponentId: null },
      data: { opponentId: userId },
    });
    if (claim.count === 0) {
      throw new ConflictException({
        code: 'BATTLE_FULL',
        message: 'Someone already joined this battle',
      });
    }
    return this.get(userId, battle.id);
  }

  async list(userId: string) {
    const rows = await this.prisma.battle.findMany({
      where: { OR: [{ challengerId: userId }, { opponentId: userId }] },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true },
    });
    return Promise.all(rows.map((r) => this.get(userId, r.id)));
  }

  async get(userId: string, id: string) {
    const battle = await this.prisma.battle.findFirst({
      where: {
        id,
        OR: [{ challengerId: userId }, { opponentId: userId }],
      },
      include: {
        challenger: { select: NAME_SELECT },
        opponent: { select: NAME_SELECT },
      },
    });
    // Anyone who is not a player gets a plain 404.
    if (!battle) throw new NotFoundException('Battle not found');
    await settleBattleForQuiz(this.prisma, battle.quizId).catch(
      () => undefined,
    );
    const fresh = await this.prisma.battle.findUniqueOrThrow({
      where: { id },
      select: { xpAwardedAt: true },
    });
    const meIsChallenger = battle.challengerId === userId;
    const [mine, theirs] = await Promise.all([
      finishedSide(this.prisma, battle.quizId, userId),
      finishedSide(
        this.prisma,
        battle.quizId,
        meIsChallenger ? battle.opponentId : battle.challengerId,
      ),
    ]);
    const bothDone = !!mine && !!theirs;
    const state = battleState({
      opponentId: battle.opponentId,
      expiresAt: battle.expiresAt,
      bothDone,
    });
    const other = meIsChallenger ? battle.opponent : battle.challenger;
    let result: 'WIN' | 'LOSE' | 'DRAW' | null = null;
    if (mine && theirs) {
      const w = decideWinner(mine, theirs);
      result = w === 'DRAW' ? 'DRAW' : w === 'A' ? 'WIN' : 'LOSE';
    }
    return {
      id: battle.id,
      // The code is only useful while someone can still join.
      code: battle.opponentId ? null : battle.code,
      quizId: battle.quizId,
      state,
      expiresAt: battle.expiresAt.toISOString(),
      isChallenger: meIsChallenger,
      opponent: other
        ? { name: publicName(other), avatar: publicAvatar(other) }
        : null,
      myScore: mine?.score ?? null,
      myDone: !!mine,
      // The other side's score stays hidden until both have finished.
      theirDone: !!theirs,
      theirScore: bothDone ? (theirs?.score ?? null) : null,
      result,
      xpEarned: fresh.xpAwardedAt && result ? xpFor(result) : 0,
    };
  }
}
