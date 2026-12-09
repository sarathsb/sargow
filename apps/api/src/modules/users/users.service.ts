import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationKind, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { checkNickname } from '../partner/nickname';

export type UpdateProfileDto = {
  displayName?: string;
  locale?: string;
  phone?: string;
};

export type UpdatePreferencesDto = {
  preferredExamIds?: string[];
  preparationLevel?: string;
  dailyStudyTargetMin?: number;
  studyGoals?: Record<string, unknown>;
  onboardingCompleted?: boolean;
  preferMalayalam?: boolean;
  streakReminders?: boolean;
  parentShareEnabled?: boolean;
  instituteBatchHint?: string;
  birthYear?: number;
  district?: string | null;
  leaderboardNickname?: string | null;
  avatar?: string | null;
  mutedPushKinds?: NotificationKind[];
  weeklyEmailOptOut?: boolean;
  quietFromHour?: number | null;
  quietUntilHour?: number | null;
};

export type CreateBookmarkDto = {
  entityType: string;
  entityId: string;
  title?: Record<string, string>;
  meta?: Record<string, unknown>;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  me(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        displayName: true,
        locale: true,
        createdAt: true,
        roles: { include: { role: { select: { code: true, name: true } } } },
        streak: true,
        xp: true,
        preference: true,
        subscriptions: {
          where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
          include: { plan: true },
          take: 1,
        },
      },
    });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.displayName !== undefined
          ? { displayName: dto.displayName }
          : {}),
        ...(dto.locale !== undefined ? { locale: dto.locale } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      },
      select: {
        id: true,
        email: true,
        phone: true,
        displayName: true,
        locale: true,
      },
    });
  }

  async getOrCreatePreferences(userId: string) {
    const existing = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    if (existing) return existing;
    return this.prisma.userPreference.create({
      data: { userId },
    });
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const existing = await this.getOrCreatePreferences(userId);
    // Write-once: a child must not be able to flip to an adult birth year.
    if (
      dto.birthYear !== undefined &&
      existing.birthYear != null &&
      existing.birthYear !== dto.birthYear
    ) {
      throw new ConflictException({
        code: 'BIRTH_YEAR_LOCKED',
        message: 'Birth year cannot be changed once set.',
      });
    }
    let nickname: string | null | undefined;
    if (dto.leaderboardNickname !== undefined) {
      const raw = dto.leaderboardNickname?.trim() ?? '';
      if (!raw) nickname = null;
      else {
        const checked = checkNickname(raw);
        if (!checked.ok) {
          throw new BadRequestException({
            code: `NICKNAME_${checked.reason}`,
            message: 'That nickname is not allowed.',
          });
        }
        nickname = checked.nickname;
      }
    }
    return this.prisma.userPreference.update({
      where: { userId },
      data: {
        ...(dto.preferredExamIds !== undefined
          ? { preferredExamIds: dto.preferredExamIds }
          : {}),
        ...(dto.preparationLevel !== undefined
          ? { preparationLevel: dto.preparationLevel }
          : {}),
        ...(dto.dailyStudyTargetMin !== undefined
          ? { dailyStudyTargetMin: dto.dailyStudyTargetMin }
          : {}),
        ...(dto.studyGoals !== undefined
          ? { studyGoals: dto.studyGoals as Prisma.InputJsonValue }
          : {}),
        ...(dto.onboardingCompleted !== undefined
          ? { onboardingCompleted: dto.onboardingCompleted }
          : {}),
        ...(dto.preferMalayalam !== undefined
          ? { preferMalayalam: dto.preferMalayalam }
          : {}),
        ...(dto.streakReminders !== undefined
          ? { streakReminders: dto.streakReminders }
          : {}),
        ...(dto.parentShareEnabled !== undefined
          ? { parentShareEnabled: dto.parentShareEnabled }
          : {}),
        ...(dto.district !== undefined ? { district: dto.district } : {}),
        ...(nickname !== undefined ? { leaderboardNickname: nickname } : {}),
        ...(dto.avatar !== undefined ? { avatar: dto.avatar } : {}),
        ...(dto.mutedPushKinds !== undefined
          ? { mutedPushKinds: [...new Set(dto.mutedPushKinds)] }
          : {}),
        ...(dto.weeklyEmailOptOut !== undefined
          ? { weeklyEmailOptOut: dto.weeklyEmailOptOut }
          : {}),
        ...(dto.quietFromHour !== undefined
          ? { quietFromHour: dto.quietFromHour }
          : {}),
        ...(dto.quietUntilHour !== undefined
          ? { quietUntilHour: dto.quietUntilHour }
          : {}),
        ...(dto.instituteBatchHint !== undefined
          ? { instituteBatchHint: dto.instituteBatchHint }
          : {}),
        ...(dto.birthYear !== undefined ? { birthYear: dto.birthYear } : {}),
      },
    });
  }

  listBookmarks(userId: string) {
    return this.prisma.bookmark.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }

  async createBookmark(userId: string, dto: CreateBookmarkDto) {
    try {
      return await this.prisma.bookmark.create({
        data: {
          userId,
          entityType: dto.entityType.toUpperCase(),
          entityId: dto.entityId,
          title: (dto.title as Prisma.InputJsonValue | undefined) ?? undefined,
          meta: (dto.meta as Prisma.InputJsonValue | undefined) ?? undefined,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Already bookmarked');
      }
      throw err;
    }
  }

  async deleteBookmark(userId: string, id: string) {
    const row = await this.prisma.bookmark.findFirst({
      where: { id, userId },
    });
    if (!row) throw new NotFoundException('Bookmark not found');
    await this.prisma.bookmark.delete({ where: { id } });
    return { deleted: true };
  }
}
