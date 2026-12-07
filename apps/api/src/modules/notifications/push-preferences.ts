import { NotificationKind } from '@prisma/client';
import { istHour } from './notification-settings.service';

/**
 * Kinds a learner may turn off as phone pushes (FR-NTF-01). SYSTEM stays on:
 * it carries security notices such as a new-device sign-in. Muted kinds still
 * reach the in-app inbox.
 */
export const MUTABLE_PUSH_KINDS = [
  NotificationKind.GENERAL,
  NotificationKind.ANNOUNCEMENT,
  NotificationKind.EXAM_REMINDER,
  NotificationKind.FEE_REMINDER,
  NotificationKind.RESULT,
  NotificationKind.ATTENDANCE,
  NotificationKind.LIVE_CLASS,
] as const;

export type PushPreference = {
  mutedPushKinds: NotificationKind[];
  quietFromHour: number | null;
  quietUntilHour: number | null;
};

/** True inside the learner's own quiet hours; the window may wrap past midnight. */
export function inPersonalQuietHours(
  pref: Pick<PushPreference, 'quietFromHour' | 'quietUntilHour'>,
  now: Date,
): boolean {
  const { quietFromHour: from, quietUntilHour: until } = pref;
  if (from == null || until == null || from === until) return false;
  const hour = istHour(now);
  return from < until
    ? hour >= from && hour < until
    : hour >= from || hour < until;
}

/** Whether a push of this kind may go to a learner with these preferences now. */
export function pushAllowed(
  pref: PushPreference | undefined,
  kind: NotificationKind | undefined,
  now: Date,
): boolean {
  if (!pref) return true;
  if (
    kind &&
    kind !== NotificationKind.SYSTEM &&
    pref.mutedPushKinds.includes(kind)
  )
    return false;
  return !inPersonalQuietHours(pref, now);
}
