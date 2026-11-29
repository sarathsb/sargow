export const ADULT_AGE = 18;

type ConsentSubject = {
  birthYear: number | null;
  parentalConsentAt: Date | null;
};

/** Unknown birth year is treated as a minor (DPDP: fail closed). Year-based on purpose. */
export function isMinor(
  birthYear: number | null,
  now: Date = new Date(),
): boolean {
  if (birthYear == null) return true;
  return now.getFullYear() - birthYear < ADULT_AGE;
}

/** Limited mode: a minor whose parent has not yet confirmed consent. */
export function isLimited(
  user: ConsentSubject,
  now: Date = new Date(),
): boolean {
  return isMinor(user.birthYear, now) && !user.parentalConsentAt;
}

/** Platform purchases are for adults only, consent or not. */
export function canPurchase(
  user: Pick<ConsentSubject, 'birthYear'>,
  now: Date = new Date(),
): boolean {
  return !isMinor(user.birthYear, now);
}
