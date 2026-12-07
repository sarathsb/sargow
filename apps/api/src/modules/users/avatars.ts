/**
 * Preset avatars (FR-LDR-03, FR-PRF-01). Learners pick one; there are no photo
 * uploads, so a child's face never appears on a leaderboard. The app maps each
 * id to its picture; keep the ids stable.
 */
export const AVATAR_IDS = [
  'owl',
  'tiger',
  'elephant',
  'peacock',
  'dolphin',
  'lion',
  'panda',
  'fox',
  'turtle',
  'bee',
  'butterfly',
  'penguin',
] as const;

export type AvatarId = (typeof AVATAR_IDS)[number];
