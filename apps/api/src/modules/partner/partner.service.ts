import { BadRequestException, Injectable } from '@nestjs/common';
import { PartnerKind, PromiseTrigger } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  displayStreak,
  MAX_STREAK_SHIELDS,
  SHIELD_EVERY_DAYS,
} from '../progress/learner-tracking';
import { checkNickname, PARTNER_KINDS, partnerStage } from './nickname';
import { isPromiseMinutes, PROMISE_MINUTES, PROMISE_TRIGGERS } from './promise';

export type PartnerView = {
  partner: {
    kind: PartnerKind;
    nickname: string;
    stage: number;
    nextStageAt: number | null;
  } | null;
  kinds: readonly PartnerKind[];
  streak: number;
  longestStreak: number;
  shields: number;
  maxShields: number;
  shieldEveryDays: number;
  /** "If it is <trigger>, I study for <minutes> minutes", or null before one is made. */
  promise: { trigger: PromiseTrigger; minutes: number } | null;
  promiseTriggers: readonly string[];
  promiseMinutes: readonly number[];
};

@Injectable()
export class PartnerService {
  constructor(private readonly prisma: PrismaService) {}

  /** The learner's partner (or null before they pick one), streak, shields and promise. */
  async get(userId: string, now: Date = new Date()): Promise<PartnerView> {
    const [partner, streak, promise] = await Promise.all([
      this.prisma.studyPartner.findUnique({ where: { userId } }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
      this.prisma.studyPromise.findUnique({ where: { userId } }),
    ]);
    const longestStreak = streak?.longestStreak ?? 0;
    return {
      partner: partner
        ? {
            kind: partner.kind,
            nickname: partner.nickname,
            ...partnerStage(longestStreak),
          }
        : null,
      kinds: PARTNER_KINDS,
      streak: displayStreak(streak, now),
      longestStreak,
      shields: streak?.shields ?? 0,
      maxShields: MAX_STREAK_SHIELDS,
      shieldEveryDays: SHIELD_EVERY_DAYS,
      promise: promise
        ? { trigger: promise.trigger, minutes: promise.minutes }
        : null,
      promiseTriggers: PROMISE_TRIGGERS,
      promiseMinutes: PROMISE_MINUTES,
    };
  }

  /** Picks or renames the partner. The nickname is checked here, not trusted from the app. */
  async save(userId: string, dto: { kind: PartnerKind; nickname: string }) {
    const checked = checkNickname(dto.nickname);
    if (!checked.ok) {
      throw new BadRequestException({
        code: `NICKNAME_${checked.reason}`,
        message: 'That name cannot be used. Pick 1 to 12 letters.',
      });
    }
    await this.prisma.studyPartner.upsert({
      where: { userId },
      create: { userId, kind: dto.kind, nickname: checked.nickname },
      update: { kind: dto.kind, nickname: checked.nickname },
    });
    return this.get(userId);
  }

  /** Makes or changes the Study Promise. */
  async savePromise(
    userId: string,
    dto: { trigger: PromiseTrigger; minutes: number },
  ) {
    if (!isPromiseMinutes(dto.minutes)) {
      throw new BadRequestException({
        code: 'PROMISE_MINUTES',
        message: `Pick one of ${PROMISE_MINUTES.join(', ')} minutes.`,
      });
    }
    await this.prisma.studyPromise.upsert({
      where: { userId },
      create: { userId, trigger: dto.trigger, minutes: dto.minutes },
      update: { trigger: dto.trigger, minutes: dto.minutes },
    });
    return this.get(userId);
  }

  async clearPromise(userId: string) {
    await this.prisma.studyPromise.deleteMany({ where: { userId } });
    return this.get(userId);
  }
}
