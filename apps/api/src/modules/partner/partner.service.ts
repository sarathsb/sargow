import { BadRequestException, Injectable } from '@nestjs/common';
import { PartnerKind } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import {
  displayStreak,
  MAX_STREAK_SHIELDS,
  SHIELD_EVERY_DAYS,
} from '../progress/learner-tracking';
import { checkNickname, PARTNER_KINDS, partnerStage } from './nickname';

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
};

@Injectable()
export class PartnerService {
  constructor(private readonly prisma: PrismaService) {}

  /** The learner's partner (or null before they pick one), streak and shields. */
  async get(userId: string, now: Date = new Date()): Promise<PartnerView> {
    const [partner, streak] = await Promise.all([
      this.prisma.studyPartner.findUnique({ where: { userId } }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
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
}
