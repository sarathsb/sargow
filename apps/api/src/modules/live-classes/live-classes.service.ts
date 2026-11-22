import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  LiveBookingStatus,
  LiveSessionKind,
  LiveSessionStatus,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
  RefundStatus,
  TeacherStatus,
} from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { canPurchase } from '../family/minor-rules';
import { RazorpayClient } from '../payments/razorpay.client';
import {
  AdminBookingQueryDto,
  AdminSessionQueryDto,
  BookSlotDto,
  LiveClassQueryDto,
  ReviewDto,
  ScheduleClassDto,
  ScopeQueryDto,
} from './dto/live.dto';
import {
  CancelActor,
  HOLD_MINUTES,
  cancellationTerms,
  joinWindow,
  teacherShare,
} from './live-rules';
import {
  LiveVideoService,
  expireLapsedHolds,
  isHostOverlap,
  istLabel,
  notifyLive,
  overlapConflict,
} from './live-support';
import { TeachersService, recomputeRating } from './teachers.service';

type Db = Prisma.TransactionClient;
const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };
const ACTIVE = [LiveBookingStatus.HOLD, LiveBookingStatus.CONFIRMED];
const MAX_CAPACITY: Record<LiveSessionKind, number> = {
  ONE_TO_ONE: 1,
  GROUP: 10,
  WEBINAR: 500,
};

const SESSION_CARD = {
  id: true,
  kind: true,
  title: true,
  description: true,
  subject: true,
  startsAt: true,
  endsAt: true,
  capacity: true,
  priceInPaise: true,
  status: true,
  cancelReason: true,
  teacher: {
    select: {
      id: true,
      headline: true,
      ratingAvg: true,
      user: { select: { displayName: true } },
    },
  },
} satisfies Prisma.LiveSessionSelect;

function newRoomId() {
  return randomBytes(12).toString('hex');
}

@Injectable()
export class LiveClassesService {
  private readonly logger = new Logger(LiveClassesService.name);
  private sweeping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly teachers: TeachersService,
    private readonly razorpay: RazorpayClient,
    private readonly video: LiveVideoService,
  ) {}

  // ─── Booking a 1:1 slot ───────────────────────────────────────────────────

  async bookSlot(studentId: string, dto: BookSlotDto) {
    const offering = await this.prisma.teacherOffering.findFirst({
      where: {
        id: dto.offeringId,
        isActive: true,
        teacher: { status: TeacherStatus.VERIFIED },
      },
      include: { teacher: true },
    });
    if (!offering) throw new NotFoundException('Session type not found');
    const teacher = offering.teacher;
    if (offering.priceInPaise > 0) await this.assertCanPurchase(studentId);
    if (teacher.userId === studentId) {
      throw new BadRequestException("You can't book your own session");
    }
    if (offering.isTrial) {
      const used = await this.prisma.liveBooking.count({
        where: {
          studentUserId: studentId,
          offering: { teacherId: teacher.id, isTrial: true },
          status: {
            notIn: [LiveBookingStatus.CANCELLED, LiveBookingStatus.EXPIRED],
          },
        },
      });
      if (used)
        throw new ConflictException(
          'You have already had a free trial with this teacher',
        );
    }

    await this.expireHolds(this.prisma, teacher.userId);
    const startsAt = new Date(dto.startsAt);
    const { days } = await this.teachers.slots(teacher.id, offering.id);
    const valid = days.some((d) => d.slots.includes(startsAt.toISOString()));
    if (!valid) throw overlapConflict();
    const endsAt = new Date(
      startsAt.getTime() + offering.durationMinutes * 60_000,
    );
    await this.assertStudentFree(studentId, startsAt, endsAt);

    const paid = offering.priceInPaise > 0;
    try {
      const booking = await this.prisma.$transaction(async (tx) => {
        await this.expireHolds(tx, teacher.userId);
        const session = await tx.liveSession.create({
          data: {
            kind: LiveSessionKind.ONE_TO_ONE,
            title: offering.title,
            subject: offering.subject,
            hostUserId: teacher.userId,
            teacherId: teacher.id,
            startsAt,
            endsAt,
            capacity: 1,
            priceInPaise: offering.priceInPaise,
            roomId: newRoomId(),
            createdByUserId: studentId,
          },
        });
        return tx.liveBooking.create({
          data: {
            sessionId: session.id,
            studentUserId: studentId,
            offeringId: offering.id,
            priceInPaise: offering.priceInPaise,
            status: paid ? LiveBookingStatus.HOLD : LiveBookingStatus.CONFIRMED,
            holdExpiresAt: paid
              ? new Date(Date.now() + HOLD_MINUTES * 60_000)
              : null,
          },
          include: { session: true },
        });
      }, TX_OPTIONS);
      if (!paid) {
        await notifyLive(
          this.prisma,
          [studentId, teacher.userId],
          'Class booked',
          `${offering.title} · ${istLabel(startsAt)}`,
          { sessionId: booking.sessionId, bookingId: booking.id },
        );
      }
      return this.withCheckout(booking.id, studentId);
    } catch (err) {
      if (isHostOverlap(err)) throw overlapConflict();
      throw err;
    }
  }

  // ─── Enrolling in a group class or webinar ────────────────────────────────

  async enroll(studentId: string, sessionId: string) {
    const booking = await this.prisma.$transaction(async (tx) => {
      // Lock the class row so two last-seat enrolments can't both succeed.
      await tx.$queryRaw`SELECT id FROM live_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
      const session = await tx.liveSession.findFirst({
        where: {
          id: sessionId,
          kind: { in: [LiveSessionKind.GROUP, LiveSessionKind.WEBINAR] },
          status: LiveSessionStatus.SCHEDULED,
        },
      });
      if (!session) throw new NotFoundException('Class not found');
      if (session.hostUserId === studentId) {
        throw new BadRequestException("You're teaching this class");
      }
      if (session.endsAt <= new Date())
        throw new BadRequestException('This class has ended');
      if (session.priceInPaise > 0) await this.assertCanPurchase(studentId);
      await this.expireHolds(tx, session.hostUserId);

      const existing = await tx.liveBooking.findUnique({
        where: {
          sessionId_studentUserId: { sessionId, studentUserId: studentId },
        },
      });
      if (existing && ACTIVE.includes(existing.status as never))
        return existing;

      const taken = await tx.liveBooking.count({
        where: { sessionId, status: { in: ACTIVE } },
      });
      if (taken >= session.capacity)
        throw new ConflictException('This class is full');

      const paid = session.priceInPaise > 0;
      const data = {
        status: paid ? LiveBookingStatus.HOLD : LiveBookingStatus.CONFIRMED,
        priceInPaise: session.priceInPaise,
        holdExpiresAt: paid
          ? new Date(Date.now() + HOLD_MINUTES * 60_000)
          : null,
        paymentId: null,
        refundInPaise: 0,
        refundStatus: RefundStatus.NONE,
        cancelReason: null,
        cancelledAt: null,
        cancelledById: null,
      };
      return existing
        ? tx.liveBooking.update({ where: { id: existing.id }, data })
        : tx.liveBooking.create({
            data: { ...data, sessionId, studentUserId: studentId },
          });
    }, TX_OPTIONS);
    if (booking.status === LiveBookingStatus.CONFIRMED) {
      const session = await this.prisma.liveSession.findUniqueOrThrow({
        where: { id: sessionId },
      });
      await notifyLive(
        this.prisma,
        [studentId],
        "You're in",
        `${session.title} · ${istLabel(session.startsAt)}`,
        { sessionId, bookingId: booking.id },
      );
    }
    return this.withCheckout(booking.id, studentId);
  }

  /** Returns the booking plus, while it is on hold, the payment order to pay. */
  async withCheckout(bookingId: string, studentId: string) {
    const booking = await this.bookingFor(studentId, bookingId);
    if (booking.status !== LiveBookingStatus.HOLD)
      return { booking, checkout: null };
    await this.assertCanPurchase(studentId);
    if (booking.holdExpiresAt && booking.holdExpiresAt <= new Date()) {
      throw new ConflictException(
        'Your hold on this class expired. Please book again.',
      );
    }

    let payment = booking.paymentId
      ? await this.prisma.payment.findUnique({
          where: { id: booking.paymentId },
        })
      : null;
    if (!payment) {
      const order = await this.razorpay.createOrder({
        amountInPaise: booking.priceInPaise,
        currency: 'INR',
        receipt: `live_${booking.id.slice(0, 30)}`,
        notes: { bookingId: booking.id, purpose: 'LIVE_CLASS' },
      });
      payment = await this.prisma.$transaction(async (tx) => {
        const created = await tx.payment.create({
          data: {
            userId: studentId,
            purpose: PaymentPurpose.LIVE_CLASS,
            provider: 'razorpay',
            providerOrderId: order.id,
            amountInPaise: booking.priceInPaise,
            status: PaymentStatus.CREATED,
            metadata: {
              bookingId: booking.id,
              createdBy: studentId,
              stub: order.stub ?? false,
            },
          },
        });
        await tx.liveBooking.update({
          where: { id: booking.id },
          data: { paymentId: created.id },
        });
        return created;
      });
    }
    const meta = (payment.metadata ?? {}) as { stub?: boolean };
    return {
      booking: { ...booking, paymentId: payment.id },
      checkout: {
        paymentId: payment.id,
        provider: 'razorpay',
        providerOrderId: payment.providerOrderId,
        keyId: this.razorpay.getKeyId(),
        amountInPaise: payment.amountInPaise,
        currency: payment.currency,
        holdExpiresAt: booking.holdExpiresAt,
        stub: meta.stub === true,
      },
    };
  }

  // ─── Student views ────────────────────────────────────────────────────────

  async listClasses(studentId: string, query: LiveClassQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const term = query.search?.trim();
    const where: Prisma.LiveSessionWhereInput = {
      kind: query.kind ?? {
        in: [LiveSessionKind.GROUP, LiveSessionKind.WEBINAR],
      },
      status: LiveSessionStatus.SCHEDULED,
      endsAt: { gt: new Date() },
      ...(term
        ? {
            OR: [
              { title: { contains: term, mode: 'insensitive' } },
              { subject: { contains: term, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.liveSession.findMany({
        where,
        skip,
        take,
        orderBy: { startsAt: 'asc' },
        select: {
          ...SESSION_CARD,
          _count: {
            select: { bookings: { where: { status: { in: ACTIVE } } } },
          },
        },
      }),
      this.prisma.liveSession.count({ where }),
    ]);
    const mine = await this.prisma.liveBooking.findMany({
      where: {
        studentUserId: studentId,
        sessionId: { in: rows.map((r) => r.id) },
        status: { in: ACTIVE },
      },
      select: { sessionId: true, id: true, status: true },
    });
    const byId = new Map(mine.map((b) => [b.sessionId, b]));
    return {
      items: rows.map(({ _count, ...r }) => ({
        ...r,
        seatsLeft: Math.max(0, r.capacity - _count.bookings),
        myBooking: byId.get(r.id) ?? null,
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  async classDetail(studentId: string, sessionId: string) {
    const session = await this.prisma.liveSession.findFirst({
      where: { id: sessionId, kind: { not: LiveSessionKind.ONE_TO_ONE } },
      select: {
        ...SESSION_CARD,
        _count: { select: { bookings: { where: { status: { in: ACTIVE } } } } },
      },
    });
    if (!session) throw new NotFoundException('Class not found');
    const myBooking = await this.prisma.liveBooking.findUnique({
      where: {
        sessionId_studentUserId: { sessionId, studentUserId: studentId },
      },
      select: { id: true, status: true },
    });
    const { _count, ...rest } = session;
    return {
      ...rest,
      seatsLeft: Math.max(0, rest.capacity - _count.bookings),
      myBooking,
      join: joinWindow(rest, new Date()),
    };
  }

  async myBookings(studentId: string, query: ScopeQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const now = new Date();
    const upcoming = query.scope !== 'past';
    const where: Prisma.LiveBookingWhereInput = {
      studentUserId: studentId,
      ...(upcoming
        ? {
            status: { in: ACTIVE },
            session: {
              endsAt: { gt: now },
              status: LiveSessionStatus.SCHEDULED,
            },
          }
        : {
            OR: [
              { status: { notIn: ACTIVE } },
              { session: { endsAt: { lte: now } } },
              { session: { status: { not: LiveSessionStatus.SCHEDULED } } },
            ],
            NOT: { status: LiveBookingStatus.EXPIRED },
          }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.liveBooking.findMany({
        where,
        skip,
        take,
        orderBy: { session: { startsAt: upcoming ? 'asc' : 'desc' } },
        include: { session: { select: SESSION_CARD } },
      }),
      this.prisma.liveBooking.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async bookingDetail(studentId: string, bookingId: string) {
    const booking = await this.prisma.liveBooking.findFirst({
      where: { id: bookingId, studentUserId: studentId },
      include: { session: { select: SESSION_CARD } },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    const now = new Date();
    const [review, attended] = await Promise.all([
      this.prisma.teacherReview.findUnique({
        where: {
          sessionId_studentUserId: {
            sessionId: booking.sessionId,
            studentUserId: studentId,
          },
        },
        select: { id: true, rating: true, comment: true, teacherReply: true },
      }),
      this.prisma.liveAttendance.count({
        where: { sessionId: booking.sessionId, userId: studentId },
      }),
    ]);
    const terms = cancellationTerms({
      actor: 'STUDENT',
      paidInPaise: this.paidAmount(booking),
      startsAt: booking.session.startsAt,
      now,
    });
    const active =
      ACTIVE.includes(booking.status as never) &&
      booking.session.status === LiveSessionStatus.SCHEDULED;
    return {
      ...booking,
      join: joinWindow(booking.session, now),
      canJoin: booking.status === LiveBookingStatus.CONFIRMED && active,
      cancel: active ? terms : { allowed: false, refundInPaise: 0 },
      review,
      canReview:
        !review &&
        !!booking.session.teacher &&
        attended > 0 &&
        booking.session.endsAt <= now &&
        booking.status !== LiveBookingStatus.CANCELLED,
    };
  }

  private paidAmount(booking: {
    status: LiveBookingStatus;
    priceInPaise: number;
  }) {
    return booking.status === LiveBookingStatus.CONFIRMED
      ? booking.priceInPaise
      : 0;
  }

  async cancelByStudent(studentId: string, bookingId: string, reason?: string) {
    const booking = await this.bookingFor(studentId, bookingId);
    if (!ACTIVE.includes(booking.status as never)) {
      throw new BadRequestException('This booking is already closed');
    }
    const session = await this.prisma.liveSession.findUniqueOrThrow({
      where: { id: booking.sessionId },
    });
    const terms = cancellationTerms({
      actor: 'STUDENT',
      paidInPaise: this.paidAmount(booking),
      startsAt: session.startsAt,
      now: new Date(),
    });
    if (!terms.allowed) throw new BadRequestException(terms.reason);
    await this.prisma.$transaction(async (tx) => {
      await this.closeBooking(
        tx,
        booking.id,
        studentId,
        reason || 'Cancelled by student',
        terms.refundInPaise,
      );
      if (session.kind === LiveSessionKind.ONE_TO_ONE) {
        await tx.liveSession.update({
          where: { id: session.id },
          data: {
            status: LiveSessionStatus.CANCELLED,
            cancelledAt: new Date(),
            cancelReason: 'Student cancelled',
          },
        });
        await notifyLive(
          tx,
          [session.hostUserId],
          'Session cancelled',
          `${session.title} on ${istLabel(session.startsAt)} was cancelled by the student.`,
          { sessionId: session.id },
        );
      }
    });
    return { cancelled: true, refundInPaise: terms.refundInPaise };
  }

  async review(studentId: string, bookingId: string, dto: ReviewDto) {
    const detail = await this.bookingDetail(studentId, bookingId);
    if (detail.review) {
      throw new ConflictException('You have already rated this class');
    }
    if (!detail.canReview || !detail.session.teacher) {
      throw new BadRequestException('You can rate a class after attending it');
    }
    const teacherId = detail.session.teacher.id;
    return this.prisma.$transaction(async (tx) => {
      const review = await tx.teacherReview.create({
        data: {
          teacherId,
          sessionId: detail.sessionId,
          studentUserId: studentId,
          rating: dto.rating,
          comment: dto.comment?.trim() || null,
        },
      });
      await recomputeRating(tx, teacherId);
      return review;
    });
  }

  /** Room link for a confirmed student or the host, inside the join window. */
  async join(userId: string, sessionId: string) {
    const session = await this.prisma.liveSession.findUnique({
      where: { id: sessionId },
    });
    if (!session || session.status !== LiveSessionStatus.SCHEDULED) {
      throw new NotFoundException('Class not found');
    }
    const isHost = session.hostUserId === userId;
    if (!isHost) {
      const booking = await this.prisma.liveBooking.findUnique({
        where: {
          sessionId_studentUserId: { sessionId, studentUserId: userId },
        },
      });
      // Same 404 as a missing class, so session ids can't be probed.
      if (!booking || booking.status !== LiveBookingStatus.CONFIRMED) {
        throw new NotFoundException('Class not found');
      }
    }
    const window = joinWindow(session, new Date());
    if (!window.open) {
      throw new BadRequestException(
        window.ended
          ? 'This class has ended'
          : `You can join from ${istLabel(window.opensAt)}`,
      );
    }
    const url = this.video.joinUrl(session.roomId);
    await this.prisma.liveAttendance.upsert({
      where: { sessionId_userId: { sessionId, userId } },
      create: { sessionId, userId },
      update: { lastJoinedAt: new Date(), joinCount: { increment: 1 } },
    });
    return { url, role: isHost ? 'HOST' : 'STUDENT', endsAt: session.endsAt };
  }

  // ─── Teacher side ─────────────────────────────────────────────────────────

  async teacherSessions(userId: string, query: ScopeQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const now = new Date();
    const upcoming = query.scope !== 'past';
    const where: Prisma.LiveSessionWhereInput = {
      hostUserId: userId,
      ...(upcoming
        ? { status: LiveSessionStatus.SCHEDULED, endsAt: { gt: now } }
        : {
            OR: [
              { status: { not: LiveSessionStatus.SCHEDULED } },
              { endsAt: { lte: now } },
            ],
          }),
      // A 1:1 hold that lapsed never became a session worth showing.
      NOT: {
        kind: LiveSessionKind.ONE_TO_ONE,
        bookings: { none: { status: { not: LiveBookingStatus.EXPIRED } } },
      },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.liveSession.findMany({
        where,
        skip,
        take,
        orderBy: { startsAt: upcoming ? 'asc' : 'desc' },
        omit: { roomId: true },
        include: {
          bookings: {
            where: { status: { not: LiveBookingStatus.EXPIRED } },
            select: {
              id: true,
              status: true,
              student: { select: { displayName: true } },
            },
          },
          _count: { select: { attendance: true } },
        },
      }),
      this.prisma.liveSession.count({ where }),
    ]);
    return {
      items: rows.map(({ bookings, _count, ...s }) => ({
        ...s,
        attended: _count.attendance,
        join: joinWindow(s, now),
        students: bookings.map((b) => ({
          bookingId: b.id,
          status: b.status,
          name: b.student.displayName ?? 'Student',
        })),
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  async teacherSummary(userId: string) {
    const teacher = await this.teachers.mine(userId);
    if (!teacher) return null;
    const now = new Date();
    const [upcoming, completed, earned] = await Promise.all([
      this.prisma.liveSession.count({
        where: {
          hostUserId: userId,
          status: LiveSessionStatus.SCHEDULED,
          endsAt: { gt: now },
          bookings: { some: { status: LiveBookingStatus.CONFIRMED } },
        },
      }),
      this.prisma.liveSession.count({
        where: { hostUserId: userId, status: LiveSessionStatus.COMPLETED },
      }),
      this.prisma.liveBooking.aggregate({
        where: {
          session: { hostUserId: userId },
          status: LiveBookingStatus.COMPLETED,
        },
        _sum: { priceInPaise: true },
      }),
    ]);
    const gross = earned._sum.priceInPaise ?? 0;
    return {
      status: teacher.status,
      ratingAvg: teacher.ratingAvg,
      ratingCount: teacher.ratingCount,
      upcomingSessions: upcoming,
      completedSessions: completed,
      grossInPaise: gross,
      earningsInPaise: teacherShare(gross),
    };
  }

  async scheduleClass(
    hostUserId: string,
    teacherId: string,
    dto: ScheduleClassDto,
    createdBy: string,
  ) {
    const startsAt = new Date(dto.startsAt);
    if (startsAt.getTime() < Date.now() + 60 * 60_000) {
      throw new BadRequestException('Schedule classes at least an hour ahead');
    }
    if (dto.capacity > MAX_CAPACITY[dto.kind]) {
      throw new BadRequestException(
        `${dto.kind === LiveSessionKind.GROUP ? 'Group classes' : 'Webinars'} take up to ${MAX_CAPACITY[dto.kind]} students`,
      );
    }
    if (dto.priceInPaise > 0 && dto.priceInPaise < 5000) {
      throw new BadRequestException('Paid classes start at ₹50');
    }
    try {
      return await this.prisma.liveSession.create({
        data: {
          kind: dto.kind,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          subject: dto.subject?.trim() || null,
          hostUserId,
          teacherId,
          startsAt,
          endsAt: new Date(startsAt.getTime() + dto.durationMinutes * 60_000),
          capacity: dto.capacity,
          priceInPaise: dto.priceInPaise,
          roomId: newRoomId(),
          createdByUserId: createdBy,
        },
        select: SESSION_CARD,
      });
    } catch (err) {
      if (isHostOverlap(err)) {
        throw new ConflictException(
          'The teacher already has a session at that time',
        );
      }
      throw err;
    }
  }

  async scheduleAsTeacher(userId: string, dto: ScheduleClassDto) {
    const teacher = await this.teachers.requireVerified(userId);
    return this.scheduleClass(userId, teacher.id, dto, userId);
  }

  async cancelAsTeacher(userId: string, sessionId: string, reason?: string) {
    const session = await this.prisma.liveSession.findFirst({
      where: { id: sessionId, hostUserId: userId },
    });
    if (!session) throw new NotFoundException('Session not found');
    return this.cancelSession(
      session.id,
      'TEACHER',
      userId,
      reason || 'Cancelled by the teacher',
    );
  }

  /** Cancels a whole session; every active booking is refunded in full. */
  async cancelSession(
    sessionId: string,
    actor: CancelActor,
    actorId: string,
    reason: string,
  ) {
    const session = await this.prisma.liveSession.findUnique({
      where: { id: sessionId },
      include: { bookings: { where: { status: { in: ACTIVE } } } },
    });
    if (!session) throw new NotFoundException('Session not found');
    if (
      session.status !== LiveSessionStatus.SCHEDULED ||
      session.endsAt <= new Date()
    ) {
      throw new BadRequestException('Only upcoming sessions can be cancelled');
    }
    await this.prisma.$transaction(async (tx) => {
      for (const booking of session.bookings) {
        const refund = cancellationTerms({
          actor,
          paidInPaise: this.paidAmount(booking),
          startsAt: session.startsAt,
          now: new Date(),
        }).refundInPaise;
        await this.closeBooking(tx, booking.id, actorId, reason, refund);
      }
      await tx.liveSession.update({
        where: { id: sessionId },
        data: {
          status: LiveSessionStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: reason,
        },
      });
      await notifyLive(
        tx,
        session.bookings.map((b) => b.studentUserId),
        'Class cancelled',
        `${session.title} on ${istLabel(session.startsAt)} was cancelled. Any payment will be refunded in full.`,
        { sessionId },
      );
    });
    return { cancelled: true, bookingsCancelled: session.bookings.length };
  }

  private async closeBooking(
    tx: Db,
    bookingId: string,
    actorId: string,
    reason: string,
    refund: number,
  ) {
    await tx.liveBooking.update({
      where: { id: bookingId },
      data: {
        status: LiveBookingStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelledById: actorId,
        cancelReason: reason,
        refundInPaise: refund,
        refundStatus: refund > 0 ? RefundStatus.PENDING : RefundStatus.NONE,
        holdExpiresAt: null,
      },
    });
  }

  // ─── Admin ────────────────────────────────────────────────────────────────

  async adminSessions(query: AdminSessionQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const now = new Date();
    const upcoming = query.scope !== 'past';
    const where: Prisma.LiveSessionWhereInput = {
      ...(query.kind ? { kind: query.kind } : {}),
      ...(upcoming
        ? { status: LiveSessionStatus.SCHEDULED, endsAt: { gt: now } }
        : {
            OR: [
              { status: { not: LiveSessionStatus.SCHEDULED } },
              { endsAt: { lte: now } },
            ],
          }),
      NOT: {
        kind: LiveSessionKind.ONE_TO_ONE,
        bookings: { none: { status: { not: LiveBookingStatus.EXPIRED } } },
      },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.liveSession.findMany({
        where,
        skip,
        take,
        orderBy: { startsAt: upcoming ? 'asc' : 'desc' },
        select: {
          ...SESSION_CARD,
          _count: {
            select: {
              bookings: { where: { status: { in: ACTIVE } } },
              attendance: true,
            },
          },
        },
      }),
      this.prisma.liveSession.count({ where }),
    ]);
    return {
      items: rows.map(({ _count, ...s }) => ({
        ...s,
        booked: _count.bookings,
        attended: _count.attendance,
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  async adminSchedule(
    adminId: string,
    teacherId: string,
    dto: ScheduleClassDto,
  ) {
    const teacher = await this.prisma.teacherProfile.findFirst({
      where: { id: teacherId, status: TeacherStatus.VERIFIED },
    });
    if (!teacher) throw new BadRequestException('Pick a verified teacher');
    return this.scheduleClass(teacher.userId, teacher.id, dto, adminId);
  }

  async adminBookings(query: AdminBookingQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where: Prisma.LiveBookingWhereInput = {
      ...(query.status
        ? { status: query.status }
        : { status: { not: LiveBookingStatus.EXPIRED } }),
      ...(query.refundStatus ? { refundStatus: query.refundStatus } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.liveBooking.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { displayName: true, email: true } },
          session: { select: SESSION_CARD },
          payment: {
            select: { id: true, status: true, providerPaymentId: true },
          },
        },
      }),
      this.prisma.liveBooking.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  async markRefunded(bookingId: string, reference: string) {
    const { count } = await this.prisma.liveBooking.updateMany({
      where: { id: bookingId, refundStatus: RefundStatus.PENDING },
      data: {
        refundStatus: RefundStatus.PROCESSED,
        refundReference: reference.trim(),
      },
    });
    if (!count)
      throw new NotFoundException('No refund is pending for this booking');
    return { refunded: true };
  }

  async suspendTeacher(teacherId: string, adminId: string, reason: string) {
    const sessions = await this.prisma.liveSession.findMany({
      where: {
        teacherId,
        status: LiveSessionStatus.SCHEDULED,
        startsAt: { gt: new Date() },
      },
      select: { id: true },
    });
    for (const s of sessions) {
      await this.cancelSession(
        s.id,
        'ADMIN',
        adminId,
        `Teacher unavailable: ${reason}`,
      );
    }
    return sessions.length;
  }

  // ─── Housekeeping ─────────────────────────────────────────────────────────

  /** Paid bookings start a platform purchase, which minors cannot make (DPDP). */
  private async assertCanPurchase(studentId: string) {
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId: studentId },
      select: { birthYear: true },
    });
    if (!canPurchase({ birthYear: pref?.birthYear ?? null })) {
      throw new ForbiddenException({
        code: 'MINOR_PURCHASE_BLOCKED',
        message: 'Paid sessions are not available for users under 18.',
      });
    }
  }

  private async bookingFor(studentId: string, bookingId: string) {
    const booking = await this.prisma.liveBooking.findFirst({
      where: { id: bookingId, studentUserId: studentId },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  private async assertStudentFree(
    studentId: string,
    startsAt: Date,
    endsAt: Date,
  ) {
    const clash = await this.prisma.liveBooking.count({
      where: {
        studentUserId: studentId,
        status: { in: ACTIVE },
        session: {
          status: LiveSessionStatus.SCHEDULED,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      },
    });
    if (clash)
      throw new ConflictException('You already have a class at that time');
  }

  /** Releases lapsed holds; a lapsed 1:1 hold frees the teacher's slot. */
  expireHolds(db: Db, hostUserId?: string) {
    return expireLapsedHolds(db, hostUserId);
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cronHousekeeping() {
    if (process.env.LIVE_CRON_ENABLED === 'false') return;
    await this.housekeeping();
  }

  /** Expires holds, closes finished sessions and sends 1-hour reminders. */
  async housekeeping(now = new Date()) {
    if (this.sweeping) return { skipped: true };
    this.sweeping = true;
    try {
      const expired = await this.expireHolds(this.prisma);

      const ended = await this.prisma.liveSession.findMany({
        where: { status: LiveSessionStatus.SCHEDULED, endsAt: { lte: now } },
        select: { id: true, attendance: { select: { userId: true } } },
        take: 200,
      });
      for (const s of ended) {
        const joined = s.attendance.map((a) => a.userId);
        await this.prisma.$transaction([
          this.prisma.liveBooking.updateMany({
            where: {
              sessionId: s.id,
              status: LiveBookingStatus.CONFIRMED,
              studentUserId: { in: joined },
            },
            data: { status: LiveBookingStatus.COMPLETED },
          }),
          this.prisma.liveBooking.updateMany({
            where: { sessionId: s.id, status: LiveBookingStatus.CONFIRMED },
            data: { status: LiveBookingStatus.NO_SHOW },
          }),
          this.prisma.liveBooking.updateMany({
            where: { sessionId: s.id, status: LiveBookingStatus.HOLD },
            data: { status: LiveBookingStatus.EXPIRED },
          }),
          this.prisma.liveSession.update({
            where: { id: s.id },
            data: { status: LiveSessionStatus.COMPLETED },
          }),
        ]);
      }

      const due = await this.prisma.liveBooking.findMany({
        where: {
          status: LiveBookingStatus.CONFIRMED,
          remindedAt: null,
          session: {
            status: LiveSessionStatus.SCHEDULED,
            startsAt: { gt: now, lte: new Date(now.getTime() + 60 * 60_000) },
          },
        },
        include: {
          session: { select: { id: true, title: true, startsAt: true } },
        },
        take: 500,
      });
      for (const b of due) {
        const claimed = await this.prisma.liveBooking.updateMany({
          where: { id: b.id, remindedAt: null },
          data: { remindedAt: now },
        });
        if (!claimed.count) continue;
        await notifyLive(
          this.prisma,
          [b.studentUserId],
          'Class starts soon',
          `${b.session.title} starts at ${istLabel(b.session.startsAt)}. You can join 10 minutes early.`,
          { sessionId: b.session.id, bookingId: b.id },
        );
      }
      if (expired || ended.length || due.length) {
        this.logger.log(
          `Live housekeeping: ${expired} holds expired, ${ended.length} sessions closed, ${due.length} reminders`,
        );
      }
      return { expired, closed: ended.length, reminded: due.length };
    } finally {
      this.sweeping = false;
    }
  }
}
