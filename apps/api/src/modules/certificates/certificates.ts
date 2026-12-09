import { randomInt } from 'crypto';

export const CERT_KINDS = ['LEAGUE_DIAMOND', 'LEAGUE_CHAMPION'] as const;
export type CertKind = (typeof CERT_KINDS)[number];

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;

/** Long enough that a code cannot be guessed; no look-alike letters. */
export function generateCertCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

export function isValidCertCode(code: string): boolean {
  return /^[A-HJKMNP-Z2-9]{10}$/.test(code);
}

export type LocalText = { en: string; ml: string };

/** What the certificate says, in both languages. */
export function certificateText(
  kind: CertKind,
  detail: { weekStart?: string; groupSize?: number } = {},
): { title: LocalText; detail: LocalText } {
  if (kind === 'LEAGUE_DIAMOND') {
    return {
      title: { en: 'Diamond League', ml: 'ഡയമണ്ട് ലീഗ്' },
      detail: {
        en: 'Reached the Diamond league, the top tier of weekly Sargow leagues.',
        ml: 'ആഴ്ചതോറുമുള്ള Sargow ലീഗുകളിലെ ഏറ്റവും ഉയർന്ന ഡയമണ്ട് ലീഗിൽ എത്തി.',
      },
    };
  }
  const week = detail.weekStart ?? '';
  return {
    title: { en: 'League Champion', ml: 'ലീഗ് ചാമ്പ്യൻ' },
    detail: {
      en: `Ranked first in a group of ${detail.groupSize ?? 0} for the league week starting ${week}.`,
      ml: `${week} മുതലുള്ള ലീഗ് ആഴ്ചയിൽ ${detail.groupSize ?? 0} പേരുടെ ഗ്രൂപ്പിൽ ഒന്നാമതെത്തി.`,
    },
  };
}

/** Champion needs a real contest: a group of at least 10 and a real effort. */
export const CHAMPION_MIN_GROUP = 10;
export const CHAMPION_MIN_XP = 50;
