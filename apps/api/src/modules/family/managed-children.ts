import { BadRequestException } from '@nestjs/common';

/** FR-AUTH-06: managed profiles are for KG to LP, so young children only. */
export const MAX_MANAGED_CHILDREN = 5;
export const MAX_CHILD_AGE = 10;
export const PIN_MIN = 4;
export const PIN_MAX = 6;
/** Wrong PINs in a row before the parent PIN locks. */
export const PIN_MAX_FAILURES = 5;
export const PIN_LOCK_MS = 15 * 60 * 1000;

/** Year of birth for a child aged 2 to 10 this year (year-based, like the minor rules). */
export function assertChildBirthYear(birthYear: number, now = new Date()) {
  const age = now.getFullYear() - birthYear;
  if (!Number.isInteger(birthYear) || age < 2 || age > MAX_CHILD_AGE) {
    throw new BadRequestException({
      code: 'CHILD_AGE_OUT_OF_RANGE',
      message: `Child profiles are for children aged 2 to ${MAX_CHILD_AGE}. Older children sign up with their own account and link to a parent.`,
    });
  }
}

/** Names are shown to the child and the parent only; keep them short and plain. */
export function cleanProfileName(raw: string): string {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 1 || name.length > 30) {
    throw new BadRequestException('Name must be 1 to 30 characters');
  }
  return name;
}

const PIN_FORMAT_RE = new RegExp(`^[0-9]{${PIN_MIN},${PIN_MAX}}$`);

function isEasyPin(pin: string): boolean {
  if (new Set(pin).size === 1) return true;
  const d = [...pin].map(Number);
  const step = d[1] - d[0];
  return (
    Math.abs(step) === 1 && d.every((v, i) => i === 0 || v - d[i - 1] === step)
  );
}

/** 4 to 6 digits, not all the same and not a straight run (1234, 4321). */
export function assertValidPin(pin: string) {
  if (!PIN_FORMAT_RE.test(pin)) {
    throw new BadRequestException({
      code: 'PIN_FORMAT',
      message: `The PIN must be ${PIN_MIN} to ${PIN_MAX} digits.`,
    });
  }
  if (isEasyPin(pin)) {
    throw new BadRequestException({
      code: 'PIN_TOO_EASY',
      message: 'Choose a PIN that is not all the same digit or a straight run.',
    });
  }
}

export function pinLockedFor(lockedUntil: Date | null, now = new Date()) {
  return lockedUntil && lockedUntil > now
    ? Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000)
    : 0;
}
