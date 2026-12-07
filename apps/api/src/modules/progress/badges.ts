/**
 * Badge catalogue (FR-LDR-04). Each badge is earned once, when its stat
 * reaches the target, and is kept even if the stat later drops.
 */
export type BadgeStats = {
  quizzesDone: number;
  mocksDone: number;
  longestStreak: number;
  level: number;
  masteredTopics: number;
};

export type BadgeDef = {
  code: string;
  stat: keyof BadgeStats;
  target: number;
  title: { en: string; ml: string };
  description: { en: string; ml: string };
};

/** A topic counts as mastered at this mastery score (0-100). */
export const MASTERY_THRESHOLD = 80;

export const BADGES: readonly BadgeDef[] = [
  {
    code: 'first_quiz',
    stat: 'quizzesDone',
    target: 1,
    title: { en: 'First step', ml: 'ആദ്യ ചുവട്' },
    description: {
      en: 'Finish your first quiz',
      ml: 'ആദ്യ ക്വിസ് പൂർത്തിയാക്കുക',
    },
  },
  {
    code: 'quiz_25',
    stat: 'quizzesDone',
    target: 25,
    title: { en: 'Quiz regular', ml: 'ക്വിസ് പതിവുകാരൻ' },
    description: { en: 'Finish 25 quizzes', ml: '25 ക്വിസുകൾ പൂർത്തിയാക്കുക' },
  },
  {
    code: 'quiz_100',
    stat: 'quizzesDone',
    target: 100,
    title: { en: 'Century', ml: 'സെഞ്ച്വറി' },
    description: {
      en: 'Finish 100 quizzes',
      ml: '100 ക്വിസുകൾ പൂർത്തിയാക്കുക',
    },
  },
  {
    code: 'first_mock',
    stat: 'mocksDone',
    target: 1,
    title: { en: 'Exam ready', ml: 'പരീക്ഷയ്ക്ക് തയ്യാർ' },
    description: {
      en: 'Finish a full mock test',
      ml: 'ഒരു മോക്ക് ടെസ്റ്റ് പൂർത്തിയാക്കുക',
    },
  },
  {
    code: 'mock_10',
    stat: 'mocksDone',
    target: 10,
    title: { en: 'Mock master', ml: 'മോക്ക് മാസ്റ്റർ' },
    description: {
      en: 'Finish 10 mock tests',
      ml: '10 മോക്ക് ടെസ്റ്റുകൾ പൂർത്തിയാക്കുക',
    },
  },
  {
    code: 'streak_7',
    stat: 'longestStreak',
    target: 7,
    title: { en: 'One week', ml: 'ഒരാഴ്ച' },
    description: {
      en: 'Study 7 days in a row',
      ml: 'തുടർച്ചയായി 7 ദിവസം പഠിക്കുക',
    },
  },
  {
    code: 'streak_30',
    stat: 'longestStreak',
    target: 30,
    title: { en: 'One month', ml: 'ഒരു മാസം' },
    description: {
      en: 'Study 30 days in a row',
      ml: 'തുടർച്ചയായി 30 ദിവസം പഠിക്കുക',
    },
  },
  {
    code: 'streak_100',
    stat: 'longestStreak',
    target: 100,
    title: { en: 'Unstoppable', ml: 'തടയാനാവാത്തവർ' },
    description: {
      en: 'Study 100 days in a row',
      ml: 'തുടർച്ചയായി 100 ദിവസം പഠിക്കുക',
    },
  },
  {
    code: 'level_5',
    stat: 'level',
    target: 5,
    title: { en: 'Rising star', ml: 'ഉദിക്കുന്ന താരം' },
    description: { en: 'Reach level 5', ml: 'ലെവൽ 5-ൽ എത്തുക' },
  },
  {
    code: 'level_10',
    stat: 'level',
    target: 10,
    title: { en: 'Bright mind', ml: 'തെളിഞ്ഞ മനസ്സ്' },
    description: { en: 'Reach level 10', ml: 'ലെവൽ 10-ൽ എത്തുക' },
  },
  {
    code: 'mastery_1',
    stat: 'masteredTopics',
    target: 1,
    title: { en: 'Chapter champion', ml: 'അധ്യായ ചാമ്പ്യൻ' },
    description: { en: 'Master one chapter', ml: 'ഒരു അധ്യായം സ്വന്തമാക്കുക' },
  },
  {
    code: 'mastery_10',
    stat: 'masteredTopics',
    target: 10,
    title: { en: 'Subject star', ml: 'വിഷയ താരം' },
    description: {
      en: 'Master 10 chapters',
      ml: '10 അധ്യായങ്ങൾ സ്വന്തമാക്കുക',
    },
  },
];

/** Codes the stats qualify for. */
export function qualifiedBadges(stats: BadgeStats): string[] {
  return BADGES.filter((b) => stats[b.stat] >= b.target).map((b) => b.code);
}
