import { randomInt } from 'crypto';
import { isMinor } from '../family/minor-rules';

/** Free premium days each side gets once the friend finishes a first quiz. */
export const REWARD_DAYS = 7;
/** A referrer is rewarded for at most this many friends (70 days). */
export const MAX_REWARDED = 10;
/** A friend can enter a code only in their first days on Sargow. */
export const REDEEM_WINDOW_DAYS = 14;
export const REWARD_PLAN_CODE = 'REFERRAL_REWARD';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 7;

export function generateReferralCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

export function normaliseCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]/g, '');
}

/** The programme is for adults; a child (or unknown age) neither shares nor enters a code. */
export function mayTakePart(birthYear: number | null, now = new Date()) {
  return !isMinor(birthYear, now);
}

export function withinRedeemWindow(createdAt: Date, now = new Date()) {
  return now.getTime() - createdAt.getTime() <= REDEEM_WINDOW_DAYS * 86_400_000;
}

/** New end date: the free days start after any premium the learner already has. */
export function rewardEnd(
  currentEnd: Date | null,
  now: Date,
  days = REWARD_DAYS,
) {
  const from = currentEnd && currentEnd > now ? currentEnd : now;
  return new Date(from.getTime() + days * 86_400_000);
}
