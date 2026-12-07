import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { QuestionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import {
  cleanPointsHit,
  maxAnswerLength,
  parseWrittenSpec,
  WRITTEN_TYPES,
  type WrittenSpec,
} from './written-spec';

const VISIBLE = {
  status: QuestionStatus.PUBLISHED,
  deletedAt: null,
  type: { in: [...WRITTEN_TYPES] },
};

type Mine = {
  text: string;
  pointsHit: number[];
  pointsTotal: number | null;
  checkedAt: Date | null;
  tries: number;
  updatedAt: Date;
};

/**
 * Written-answer practice (FR-ASM-06, self-check): write, then compare with
 * the model answer and tick the marking points covered. Self-marked, so the
 * result never reaches quiz scores, ranks or leaderboards.
 */
@Injectable()
export class WrittenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
  ) {}

  /** A chapter's written questions; keys stay hidden. */
  async list(topicId: string, userId: string) {
    const rows = await this.prisma.question.findMany({
      where: { ...VISIBLE, topicId },
      orderBy: [{ year: 'desc' }, { createdAt: 'asc' }],
      take: 100,
      select: {
        id: true,
        type: true,
        stem: true,
        year: true,
        source: true,
        isPremium: true,
        answerSpec: true,
        writtenAnswers: {
          where: { userId },
          select: { pointsHit: true, pointsTotal: true, checkedAt: true },
        },
      },
    });
    const premium =
      rows.some((r) => r.isPremium) &&
      (await this.entitlements.hasPremiumAccess(userId));
    return rows.map(({ answerSpec, writtenAnswers, ...q }) => {
      const mine = writtenAnswers[0];
      return {
        ...q,
        locked: q.isPremium && !premium,
        pointCount: parseWrittenSpec(answerSpec)?.points.length ?? 0,
        mine: mine
          ? {
              checked: mine.checkedAt != null,
              pointsHit: mine.pointsHit.length,
              pointsTotal: mine.pointsTotal,
            }
          : null,
      };
    });
  }

  /** One question; the key only once the learner has written an answer. */
  async get(questionId: string, userId: string) {
    const { question, spec } = await this.load(questionId, userId);
    const mine = await this.prisma.writtenAnswer.findUnique({
      where: { userId_questionId: { userId, questionId } },
    });
    return {
      ...this.shape(question),
      maxLength: maxAnswerLength(question.type),
      pointCount: spec.points.length,
      mine: mine ? this.mine(mine) : null,
      ...(mine ? this.key(spec, question.explanation) : {}),
    };
  }

  /** Saves the answer (a new try clears the old ticks) and reveals the key. */
  async answer(questionId: string, userId: string, text: string) {
    const { question, spec } = await this.load(questionId, userId);
    const clean = text.trim();
    if (!clean) throw new BadRequestException('Write your answer first');
    const max = maxAnswerLength(question.type);
    if (clean.length > max)
      throw new BadRequestException(`Keep the answer to ${max} characters`);
    const saved = await this.prisma.writtenAnswer.upsert({
      where: { userId_questionId: { userId, questionId } },
      create: { userId, questionId, text: clean },
      update: {
        text: clean,
        pointsHit: [],
        pointsTotal: null,
        checkedAt: null,
        tries: { increment: 1 },
      },
    });
    return {
      mine: this.mine(saved),
      ...this.key(spec, question.explanation),
    };
  }

  /** Stores the points the learner says they covered. */
  async selfCheck(questionId: string, userId: string, pointsHit: number[]) {
    const { spec } = await this.load(questionId, userId);
    const existing = await this.prisma.writtenAnswer.findUnique({
      where: { userId_questionId: { userId, questionId } },
      select: { userId: true },
    });
    if (!existing)
      throw new ConflictException('Write your answer before checking it');
    const hit = cleanPointsHit(pointsHit, spec.points.length);
    if (!hit) throw new BadRequestException('Unknown marking point');
    const saved = await this.prisma.writtenAnswer.update({
      where: { userId_questionId: { userId, questionId } },
      data: {
        pointsHit: hit,
        pointsTotal: spec.points.length,
        checkedAt: new Date(),
      },
    });
    return { mine: this.mine(saved) };
  }

  private async load(questionId: string, userId: string) {
    const question = await this.prisma.question.findFirst({
      where: { ...VISIBLE, id: questionId },
      select: {
        id: true,
        type: true,
        stem: true,
        explanation: true,
        year: true,
        source: true,
        isPremium: true,
        answerSpec: true,
        topic: { select: { id: true, name: true } },
      },
    });
    if (!question) throw new NotFoundException('Question not found');
    if (
      question.isPremium &&
      !(await this.entitlements.hasPremiumAccess(userId))
    ) {
      throw new ForbiddenException('Premium subscription required');
    }
    const spec = parseWrittenSpec(question.answerSpec);
    // Publishing checks the spec, so this only guards against hand edits.
    if (!spec) throw new NotFoundException('Question not found');
    return { question, spec };
  }

  private shape(q: {
    id: string;
    type: string;
    stem: unknown;
    year: number | null;
    source: string | null;
    topic: { id: string; name: unknown } | null;
  }) {
    return {
      id: q.id,
      type: q.type,
      stem: q.stem,
      year: q.year,
      source: q.source,
      topic: q.topic,
    };
  }

  private key(spec: WrittenSpec, explanation: unknown) {
    return {
      modelAnswer: spec.model,
      points: spec.points,
      explanation: explanation ?? null,
    };
  }

  private mine(m: Mine) {
    return {
      text: m.text,
      pointsHit: m.pointsHit,
      pointsTotal: m.pointsTotal,
      checked: m.checkedAt != null,
      tries: m.tries,
      updatedAt: m.updatedAt,
    };
  }
}
