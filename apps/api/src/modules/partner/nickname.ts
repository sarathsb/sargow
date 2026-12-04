/** The four study partners (the app draws them; the server only stores which). */
export const PARTNER_KINDS = ['PENCHO', 'DEEPU', 'VEZHU', 'KIRAN'] as const;
export type PartnerKind = (typeof PARTNER_KINDS)[number];

export const NICKNAME_MAX = 12;

/**
 * Rude or unsafe words a child may not use as a partner's name. Matched after
 * lower-casing and removing spaces, digits and punctuation, so "f u c k" and
 * "f.u.c.k" are caught too. Extend this list as moderators find more; it is a
 * first filter, not a promise that nothing slips through.
 */
const BLOCKED = [
  'fuck',
  'shit',
  'bitch',
  'bastard',
  'asshole',
  'dick',
  'pussy',
  'slut',
  'whore',
  'sex',
  'porn',
  'nude',
  'rape',
  'kill',
  'suicide',
  'nigga',
  'nigger',
  'poda',
  'patti',
  'thendi',
  'kunna',
  'koothi',
  'pooru',
  'thayoli',
  'പട്ടി',
  'തെണ്ടി',
  'പൂറ്',
  'കുണ്ണ',
  'കൂത്തി',
  'തായോളി',
  'മൈര്',
];

export type NicknameResult =
  | { ok: true; nickname: string }
  | {
      ok: false;
      reason: 'EMPTY' | 'TOO_LONG' | 'BAD_CHARACTERS' | 'NOT_ALLOWED';
    };

/**
 * A partner's nickname: 1 to 12 letters (English or Malayalam) with single
 * spaces between words. Digits, symbols and links are not allowed, which also
 * stops phone numbers and handles being typed in as "names".
 */
export function checkNickname(raw: string): NicknameResult {
  const nickname = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (nickname.length === 0) return { ok: false, reason: 'EMPTY' };
  if ([...nickname].length > NICKNAME_MAX)
    return { ok: false, reason: 'TOO_LONG' };
  if (!/^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u.test(nickname)) {
    return { ok: false, reason: 'BAD_CHARACTERS' };
  }
  const squashed = nickname.toLowerCase().replace(/[^\p{L}\p{M}]/gu, '');
  if (BLOCKED.some((w) => squashed.includes(w))) {
    return { ok: false, reason: 'NOT_ALLOWED' };
  }
  return { ok: true, nickname };
}

/** Growth stage 1-5 from the longest streak; the partner never shrinks. */
export const STAGE_STARTS = [0, 3, 7, 14, 30] as const;

export function partnerStage(longestStreak: number) {
  let stage = 1;
  STAGE_STARTS.forEach((start, i) => {
    if (longestStreak >= start) stage = i + 1;
  });
  const nextStageAt = stage < STAGE_STARTS.length ? STAGE_STARTS[stage] : null;
  return { stage, nextStageAt };
}
