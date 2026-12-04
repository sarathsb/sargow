import { ForbiddenException } from '@nestjs/common';

const istText = (d: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(d) + ' IST';

/** New attempts only inside the test's window; resuming one already started is still allowed. */
export function assertAttemptWindow(
  t: { opensAt: Date | null; closesAt: Date | null },
  now = new Date(),
) {
  if (t.opensAt && now < t.opensAt) {
    throw new ForbiddenException(`This test opens on ${istText(t.opensAt)}.`);
  }
  if (t.closesAt && now >= t.closesAt) {
    throw new ForbiddenException(`This test closed on ${istText(t.closesAt)}.`);
  }
}
