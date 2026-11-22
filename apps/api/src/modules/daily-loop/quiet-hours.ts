import { studyDayBounds } from '../progress/learner-tracking';

const HOUR_MS = 3_600_000;
const QUIET_FROM_HOUR = 22;
const QUIET_UNTIL_HOUR = 7;

/** True from 22:00 through 06:59 IST: no pushes to learners in this window. */
export function isQuietHour(now: Date): boolean {
  const sinceMidnight = now.getTime() - studyDayBounds(now).start.getTime();
  return (
    sinceMidnight < QUIET_UNTIL_HOUR * HOUR_MS ||
    sinceMidnight >= QUIET_FROM_HOUR * HOUR_MS
  );
}
