import { randomInt } from 'crypto';

export const BATTLE_SIZE = 10;
/** Both players must finish inside this window. */
export const BATTLE_HOURS = 48;
export const BATTLE_DURATION_SEC = 15 * 60;
export const MAX_OPEN_BATTLES = 5;
export const WIN_XP = 20;
export const DRAW_XP = 15;
export const LOSE_XP = 10;
/** Without confusable letters, like the family invite code. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const BATTLE_CODE_LENGTH = 6;

export function generateBattleCode(): string {
  let code = '';
  for (let i = 0; i < BATTLE_CODE_LENGTH; i += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export type Side = { score: number; timeSec: number } | null;

/** Higher score wins; equal scores go to the faster player; equal again is a draw. */
export function decideWinner(a: NonNullable<Side>, b: NonNullable<Side>) {
  if (a.score !== b.score) return a.score > b.score ? 'A' : 'B';
  if (a.timeSec !== b.timeSec) return a.timeSec < b.timeSec ? 'A' : 'B';
  return 'DRAW';
}

export function xpFor(result: 'WIN' | 'LOSE' | 'DRAW') {
  return result === 'WIN' ? WIN_XP : result === 'LOSE' ? LOSE_XP : DRAW_XP;
}

export type BattleState = 'WAITING' | 'ACTIVE' | 'DONE' | 'EXPIRED';

/** WAITING: no opponent yet. ACTIVE: playing. DONE: both finished. EXPIRED: time ran out. */
export function battleState(b: {
  opponentId: string | null;
  expiresAt: Date;
  bothDone: boolean;
  now?: Date;
}): BattleState {
  if (b.bothDone) return 'DONE';
  if ((b.now ?? new Date()) >= b.expiresAt) return 'EXPIRED';
  return b.opponentId ? 'ACTIVE' : 'WAITING';
}
