import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LiveSessionStatus,
  Prisma,
  ReviewStatus,
  TeacherStatus,
} from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { GroupsService } from '../exams/groups.service';
import {
  AddTimeOffDto,
  AdminReviewQueryDto,
  AdminTeacherQueryDto,
  CreateOfferingDto,
  ReplyReviewDto,
  SetAvailabilityDto,
  TeacherSearchDto,
  UpdateOfferingDto,
  UpsertTeacherProfileDto,
} from './dto/live.dto';
import {
  findRuleOverlap,
  formatClock,
  generateSlots,
  istDateKey,
  parseClock,
} from './live-rules';
import { expireLapsedHolds, notifyLive } from './live-support';

const PUBLIC_USER = { select: { id: true, displayName: true } };

/** Only a first name leaves the platform for reviews (privacy, DPDP). */
function firstName(name?: string | null) {
  return (name ?? 'Student').trim().split(/\s+/)[0] || 'Student';
}

@Injectable()
export class TeachersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
  ) {}

  // ─── Student-facing ───────────────────────────────────────────────────────

  async search(query: TeacherSearchDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const term = query.search?.trim();
    const where: Prisma.TeacherProfileWhereInput = {
      status: TeacherStatus.VERIFIED,
      user: { isActive: true, isSuspended: false },
      ...(query.language ? { languages: { has: query.language } } : {}),
      ...(query.level ? { levels: { has: query.level } } : {}),
      ...(query.maxPriceInPaise !== undefined
        ? {
            offerings: {
              some: {
                isActive: true,
                priceInPaise: { lte: query.maxPriceInPaise },
              },
            },
          }
        : {}),
      ...(term
        ? {
            OR: [
              { headline: { contains: term, mode: 'insensitive' } },
              { bio: { contains: term, mode: 'insensitive' } },
              { subjects: { has: term } },
              {
                user: { displayName: { contains: term, mode: 'insensitive' } },
              },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.teacherProfile.findMany({
        where,
        skip,
        take,
        orderBy: [
          { ratingAvg: 'desc' },
          { ratingCount: 'desc' },
          { createdAt: 'asc' },
        ],
        include: {
          user: PUBLIC_USER,
          offerings: {
            where: { isActive: true },
            select: { priceInPaise: true, isTrial: true },
          },
        },
      }),
      this.prisma.teacherProfile.count({ where }),
    ]);
    const items = rows.map(({ offerings, ...t }) => ({
      id: t.id,
      name: t.user.displayName ?? 'Teacher',
      headline: t.headline,
      subjects: t.subjects,
      levels: t.levels,
      languages: t.languages,
      experienceYears: t.experienceYears,
      ratingAvg: t.ratingAvg,
      ratingCount: t.ratingCount,
      fromPriceInPaise: offerings.length
        ? Math.min(
            ...offerings.filter((o) => !o.isTrial).map((o) => o.priceInPaise),
            Infinity,
          )
        : null,
      hasFreeTrial: offerings.some((o) => o.isTrial),
    }));
    return {
      items: items.map((i) => ({
        ...i,
        fromPriceInPaise: Number.isFinite(i.fromPriceInPaise)
          ? i.fromPriceInPaise
          : null,
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  async publicProfile(id: string) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id, status: TeacherStatus.VERIFIED },
      include: {
        user: PUBLIC_USER,
        offerings: {
          where: { isActive: true },
          orderBy: [{ isTrial: 'desc' }, { priceInPaise: 'asc' }],
        },
        reviews: {
          where: { status: ReviewStatus.VISIBLE },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { student: { select: { displayName: true } } },
        },
      },
    });
    if (!teacher) throw new NotFoundException('Teacher not found');
    const now = new Date();
    const [sessionsTaught, upcomingClasses] = await Promise.all([
      this.prisma.liveSession.count({
        where: { teacherId: id, status: LiveSessionStatus.COMPLETED },
      }),
      this.prisma.liveSession.findMany({
        where: {
          teacherId: id,
          status: LiveSessionStatus.SCHEDULED,
          kind: { not: 'ONE_TO_ONE' },
          endsAt: { gt: now },
        },
        orderBy: { startsAt: 'asc' },
        take: 5,
        select: {
          id: true,
          kind: true,
          title: true,
          startsAt: true,
          endsAt: true,
          priceInPaise: true,
        },
      }),
    ]);
    return {
      id: teacher.id,
      name: teacher.user.displayName ?? 'Teacher',
      headline: teacher.headline,
      bio: teacher.bio,
      qualifications: teacher.qualifications,
      experienceYears: teacher.experienceYears,
      subjects: teacher.subjects,
      levels: teacher.levels,
      languages: teacher.languages,
      ratingAvg: teacher.ratingAvg,
      ratingCount: teacher.ratingCount,
      sessionsTaught,
      offerings: teacher.offerings.map((o) => ({
        id: o.id,
        title: o.title,
        subject: o.subject,
        durationMinutes: o.durationMinutes,
        priceInPaise: o.priceInPaise,
        isTrial: o.isTrial,
      })),
      reviews: teacher.reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        teacherReply: r.teacherReply,
        studentName: firstName(r.student.displayName),
        createdAt: r.createdAt,
      })),
      upcomingClasses,
    };
  }

  /** Free start times for one offering over the next two weeks. */
  async slots(teacherId: string, offeringId: string, now = new Date()) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id: teacherId, status: TeacherStatus.VERIFIED },
      include: { availability: true },
    });
    if (!teacher) throw new NotFoundException('Teacher not found');
    const offering = await this.prisma.teacherOffering.findFirst({
      where: { id: offeringId, teacherId, isActive: true },
    });
    if (!offering) throw new NotFoundException('Session type not found');

    await expireLapsedHolds(this.prisma, teacher.userId);
    const horizon = new Date(now.getTime() + 16 * 86_400_000);
    const [busy, timeOff] = await Promise.all([
      this.prisma.liveSession.findMany({
        where: {
          hostUserId: teacher.userId,
          status: LiveSessionStatus.SCHEDULED,
          endsAt: { gt: now },
          startsAt: { lt: horizon },
        },
        select: { startsAt: true, endsAt: true },
      }),
      this.prisma.teacherTimeOff.findMany({
        where: {
          teacherId,
          date: { gte: new Date(`${istDateKey(now)}T00:00:00Z`) },
        },
        select: { date: true },
      }),
    ]);
    const starts = generateSlots({
      rules: teacher.availability,
      timeOff: new Set(timeOff.map((t) => t.date.toISOString().slice(0, 10))),
      busy,
      durationMinutes: offering.durationMinutes,
      bufferMinutes: teacher.bufferMinutes,
      maxPerDay: teacher.maxSessionsPerDay,
      now,
    });
    const days = new Map<string, string[]>();
    for (const start of starts) {
      const key = istDateKey(start);
      days.set(key, [...(days.get(key) ?? []), start.toISOString()]);
    }
    return {
      offeringId,
      durationMinutes: offering.durationMinutes,
      timezone: teacher.timezone,
      days: [...days.entries()].map(([date, slots]) => ({ date, slots })),
    };
  }

  // ─── Teacher self-service ─────────────────────────────────────────────────

  async mine(userId: string) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { userId },
      include: {
        availability: { orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }] },
        timeOff: {
          where: {
            date: { gte: new Date(`${istDateKey(new Date())}T00:00:00Z`) },
          },
          orderBy: { date: 'asc' },
        },
        offerings: { orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }] },
      },
    });
    if (!teacher) return null;
    return {
      ...teacher,
      availability: teacher.availability.map((a) => ({
        id: a.id,
        weekday: a.weekday,
        start: formatClock(a.startMinute),
        end: formatClock(a.endMinute),
      })),
      timeOff: teacher.timeOff.map((t) => ({
        id: t.id,
        date: t.date.toISOString().slice(0, 10),
        reason: t.reason,
      })),
    };
  }

  async upsertMine(userId: string, dto: UpsertTeacherProfileDto) {
    await this.groups.assertCodes([...new Set(dto.levels)]);
    const existing = await this.prisma.teacherProfile.findUnique({
      where: { userId },
    });
    const data = {
      headline: dto.headline.trim(),
      bio: dto.bio.trim(),
      qualifications: dto.qualifications as unknown as Prisma.InputJsonValue,
      experienceYears: dto.experienceYears,
      subjects: [...new Set(dto.subjects.map((s) => s.trim()))],
      levels: [...new Set(dto.levels)],
      languages: [...new Set(dto.languages.map((l) => l.trim()))],
    };
    if (!existing) {
      await this.prisma.teacherProfile.create({ data: { ...data, userId } });
    } else {
      await this.prisma.teacherProfile.update({
        where: { userId },
        // A rejected application goes back into the review queue when edited.
        data:
          existing.status === TeacherStatus.REJECTED
            ? { ...data, status: TeacherStatus.PENDING, statusReason: null }
            : data,
      });
    }
    return this.mine(userId);
  }

  private async requireMine(userId: string) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { userId },
    });
    if (!teacher)
      throw new NotFoundException('Create your teacher profile first');
    return teacher;
  }

  async setAvailability(userId: string, dto: SetAvailabilityDto) {
    const teacher = await this.requireMine(userId);
    const rules = dto.rules.map((r) => {
      const startMinute = parseClock(r.start);
      const endMinute = parseClock(r.end);
      if (
        startMinute === null ||
        endMinute === null ||
        startMinute >= endMinute
      ) {
        throw new BadRequestException(`Check the hours ${r.start}–${r.end}`);
      }
      return { weekday: r.weekday, startMinute, endMinute };
    });
    const overlap = findRuleOverlap(rules);
    if (overlap) {
      throw new BadRequestException('Two time ranges on the same day overlap');
    }
    await this.prisma.$transaction([
      this.prisma.teacherAvailability.deleteMany({
        where: { teacherId: teacher.id },
      }),
      this.prisma.teacherAvailability.createMany({
        data: rules.map((r) => ({ ...r, teacherId: teacher.id })),
      }),
      this.prisma.teacherProfile.update({
        where: { id: teacher.id },
        data: {
          bufferMinutes: dto.bufferMinutes,
          maxSessionsPerDay: dto.maxSessionsPerDay,
        },
      }),
    ]);
    return this.mine(userId);
  }

  async addTimeOff(userId: string, dto: AddTimeOffDto) {
    const teacher = await this.requireMine(userId);
    if (dto.date < istDateKey(new Date())) {
      throw new BadRequestException('Pick today or a later date');
    }
    return this.prisma.teacherTimeOff.upsert({
      where: {
        teacherId_date: {
          teacherId: teacher.id,
          date: new Date(`${dto.date}T00:00:00Z`),
        },
      },
      create: {
        teacherId: teacher.id,
        date: new Date(`${dto.date}T00:00:00Z`),
        reason: dto.reason,
      },
      update: { reason: dto.reason },
    });
  }

  async removeTimeOff(userId: string, id: string) {
    const teacher = await this.requireMine(userId);
    const { count } = await this.prisma.teacherTimeOff.deleteMany({
      where: { id, teacherId: teacher.id },
    });
    if (!count) throw new NotFoundException('Day off not found');
    return { removed: true };
  }

  async createOffering(userId: string, dto: CreateOfferingDto) {
    const teacher = await this.requireMine(userId);
    const isTrial = dto.isTrial ?? false;
    if (isTrial) {
      if (dto.priceInPaise !== 0 || dto.durationMinutes > 30) {
        throw new BadRequestException(
          'A free trial must be free and 30 minutes at most',
        );
      }
      const trial = await this.prisma.teacherOffering.count({
        where: { teacherId: teacher.id, isTrial: true, isActive: true },
      });
      if (trial)
        throw new BadRequestException('You already offer a free trial');
    } else if (dto.priceInPaise > 0 && dto.priceInPaise < 5000) {
      throw new BadRequestException('Paid sessions start at ₹50');
    }
    return this.prisma.teacherOffering.create({
      data: {
        teacherId: teacher.id,
        title: dto.title.trim(),
        subject: dto.subject?.trim() || null,
        durationMinutes: dto.durationMinutes,
        priceInPaise: dto.priceInPaise,
        isTrial,
      },
    });
  }

  async updateOffering(userId: string, id: string, dto: UpdateOfferingDto) {
    const teacher = await this.requireMine(userId);
    const offering = await this.prisma.teacherOffering.findFirst({
      where: { id, teacherId: teacher.id },
    });
    if (!offering) throw new NotFoundException('Session type not found');
    if (offering.isTrial && dto.priceInPaise) {
      throw new BadRequestException('A free trial stays free');
    }
    if (dto.priceInPaise && dto.priceInPaise < 5000) {
      throw new BadRequestException('Paid sessions start at ₹50');
    }
    return this.prisma.teacherOffering.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.priceInPaise !== undefined
          ? { priceInPaise: dto.priceInPaise }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async replyToReview(userId: string, reviewId: string, dto: ReplyReviewDto) {
    const teacher = await this.requireMine(userId);
    const { count } = await this.prisma.teacherReview.updateMany({
      where: { id: reviewId, teacherId: teacher.id },
      data: { teacherReply: dto.reply.trim() },
    });
    if (!count) throw new NotFoundException('Review not found');
    return { replied: true };
  }

  async requireVerified(userId: string) {
    const teacher = await this.requireMine(userId);
    if (teacher.status !== TeacherStatus.VERIFIED) {
      throw new ForbiddenException('Your teacher profile is not verified yet');
    }
    return teacher;
  }

  // ─── Admin ────────────────────────────────────────────────────────────────

  async adminList(query: AdminTeacherQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const term = query.search?.trim();
    const where: Prisma.TeacherProfileWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(term
        ? {
            OR: [
              { headline: { contains: term, mode: 'insensitive' } },
              {
                user: { displayName: { contains: term, mode: 'insensitive' } },
              },
              { user: { email: { contains: term, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.teacherProfile.findMany({
        where,
        skip,
        take,
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
        include: {
          user: {
            select: { id: true, displayName: true, email: true, phone: true },
          },
          offerings: { where: { isActive: true } },
          _count: { select: { sessions: true, availability: true } },
        },
      }),
      this.prisma.teacherProfile.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  /** Sets the teacher's status. Suspension cancelling sessions is done by the caller. */
  async decide(
    id: string,
    status: TeacherStatus,
    reason: string | undefined,
    adminId: string,
  ) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { id },
    });
    if (!teacher) throw new NotFoundException('Teacher not found');
    if (status !== TeacherStatus.VERIFIED && !reason?.trim()) {
      throw new BadRequestException('Give the teacher a reason');
    }
    const updated = await this.prisma.teacherProfile.update({
      where: { id },
      data: {
        status,
        statusReason: status === TeacherStatus.VERIFIED ? null : reason!.trim(),
        reviewedAt: new Date(),
        reviewedByUserId: adminId,
      },
    });
    const message =
      status === TeacherStatus.VERIFIED
        ? 'Your teacher profile is verified. Students can now find and book you.'
        : status === TeacherStatus.REJECTED
          ? `Your teacher application needs changes: ${reason!.trim()}`
          : `Your teacher profile is suspended: ${reason!.trim()}`;
    await notifyLive(
      this.prisma,
      [teacher.userId],
      'Teacher profile update',
      message,
      {
        teacherId: id,
      },
    );
    return updated;
  }

  async adminReviews(query: AdminReviewQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where: Prisma.TeacherReviewWhereInput = query.status
      ? { status: query.status }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.teacherReview.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { displayName: true } },
          teacher: { include: { user: { select: { displayName: true } } } },
          session: { select: { title: true, startsAt: true } },
        },
      }),
      this.prisma.teacherReview.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async moderateReview(id: string, status: ReviewStatus) {
    const review = await this.prisma.teacherReview.findUnique({
      where: { id },
    });
    if (!review) throw new NotFoundException('Review not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.teacherReview.update({ where: { id }, data: { status } });
      await recomputeRating(tx, review.teacherId);
    });
    return { id, status };
  }
}

/** Rating = average of visible reviews, kept on the profile for sorting. */
export async function recomputeRating(
  tx: Prisma.TransactionClient,
  teacherId: string,
) {
  const agg = await tx.teacherReview.aggregate({
    where: { teacherId, status: ReviewStatus.VISIBLE },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await tx.teacherProfile.update({
    where: { id: teacherId },
    data: {
      ratingAvg: Math.round((agg._avg.rating ?? 0) * 10) / 10,
      ratingCount: agg._count._all,
    },
  });
}
