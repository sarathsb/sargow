import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LiveBookingStatus,
  LiveSessionKind,
  LiveSessionStatus,
  NotificationKind,
  Prisma,
  RefundStatus,
} from '@prisma/client';
import { isProductionNode } from '../../config/production-config';

type Db = Prisma.TransactionClient;

/** In-app notifications for class events. Push delivery follows the inbox. */
export async function notifyLive(
  db: Db,
  userIds: string[],
  title: string,
  body: string,
  data: Record<string, string>,
) {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (!unique.length) return;
  await db.notification.createMany({
    data: unique.map((userId) => ({
      userId,
      kind: NotificationKind.LIVE_CLASS,
      title: { en: title },
      body: { en: body },
      data,
      relatedEntityType: 'LIVE_SESSION',
      relatedEntityId: data.sessionId,
      sentAt: new Date(),
    })),
  });
}

/** Postgres exclusion violation on the host-overlap constraint. */
export function isHostOverlap(err: unknown) {
  const text = err instanceof Error ? err.message : String(err);
  return (
    text.includes('live_sessions_no_host_overlap') || text.includes('23P01')
  );
}

export function overlapConflict() {
  return new ConflictException(
    'That time is no longer free. Please pick another slot.',
  );
}

/** Formats an instant as "Mon 9 Nov, 4:00 pm" in IST for messages. */
export function istLabel(at: Date) {
  return at.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Called inside the payment transaction once a LIVE_CLASS payment succeeds.
 * Confirms the held booking; if the hold already lapsed and the seat was
 * released, the booking is cancelled with a full refund queued instead.
 */
export async function confirmLiveBookingPaymentTx(tx: Db, paymentId: string) {
  const booking = await tx.liveBooking.findUnique({
    where: { paymentId },
    include: { session: true },
  });
  if (!booking) return;
  if (
    booking.status === LiveBookingStatus.HOLD &&
    booking.session.status === LiveSessionStatus.SCHEDULED
  ) {
    await tx.liveBooking.update({
      where: { id: booking.id },
      data: { status: LiveBookingStatus.CONFIRMED, holdExpiresAt: null },
    });
    await notifyLive(
      tx,
      [booking.studentUserId, booking.session.hostUserId],
      'Class confirmed',
      `${booking.session.title} · ${istLabel(booking.session.startsAt)}`,
      { sessionId: booking.sessionId, bookingId: booking.id },
    );
    return;
  }
  if (booking.status === LiveBookingStatus.CONFIRMED) return;
  await tx.liveBooking.update({
    where: { id: booking.id },
    data: {
      status: LiveBookingStatus.CANCELLED,
      cancelReason: 'Payment arrived after the slot was released',
      cancelledAt: new Date(),
      refundInPaise: booking.priceInPaise,
      refundStatus: RefundStatus.PENDING,
    },
  });
  await notifyLive(
    tx,
    [booking.studentUserId],
    'Payment will be refunded',
    `Your hold on ${booking.session.title} expired before payment completed. The full amount will be refunded.`,
    { sessionId: booking.sessionId, bookingId: booking.id },
  );
}

/**
 * Video rooms. Uses a Jitsi deployment at LIVE_VIDEO_BASE_URL. Production must
 * point at a self-hosted instance (recording for minors, FR-LIV-06); the public
 * meet.jit.si server is a development default only.
 */
@Injectable()
export class LiveVideoService {
  constructor(private readonly config: ConfigService) {}

  joinUrl(roomId: string) {
    const configured = this.config.get<string>('LIVE_VIDEO_BASE_URL');
    if (!configured && isProductionNode(this.config)) {
      throw new ServiceUnavailableException('Video classes are not configured');
    }
    const base = (configured || 'https://meet.jit.si').replace(/\/+$/, '');
    return `${base}/vidhyamithru-${roomId}`;
  }
}

/** Releases lapsed payment holds; a lapsed 1:1 hold frees the teacher's slot. */
export async function expireLapsedHolds(db: Db, hostUserId?: string) {
  const lapsed = await db.liveBooking.findMany({
    where: {
      status: LiveBookingStatus.HOLD,
      holdExpiresAt: { lte: new Date() },
      ...(hostUserId ? { session: { hostUserId } } : {}),
    },
    select: { id: true, sessionId: true, session: { select: { kind: true } } },
  });
  if (!lapsed.length) return 0;
  await db.liveBooking.updateMany({
    where: {
      id: { in: lapsed.map((b) => b.id) },
      status: LiveBookingStatus.HOLD,
    },
    data: { status: LiveBookingStatus.EXPIRED },
  });
  const oneToOne = lapsed.filter(
    (b) => b.session.kind === LiveSessionKind.ONE_TO_ONE,
  );
  if (oneToOne.length) {
    await db.liveSession.updateMany({
      where: {
        id: { in: oneToOne.map((b) => b.sessionId) },
        status: LiveSessionStatus.SCHEDULED,
      },
      data: {
        status: LiveSessionStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelReason: 'Payment hold expired',
      },
    });
  }
  return lapsed.length;
}
