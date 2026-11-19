import { ForbiddenException } from '@nestjs/common';

/** New attempts only inside the test's window; resuming one already started is still allowed. */
export function assertAttemptWindow(
  t: { opensAt: Date | null; closesAt: Date | null },
  now = new Date(),
) {
  if (t.opensAt && now < t.opensAt) {
    throw new ForbiddenException(`This test opens at ${t.opensAt.toISOString()}`);
  }
  if (t.closesAt && now >= t.closesAt) {
    throw new ForbiddenException('This test has closed');
  }
}
