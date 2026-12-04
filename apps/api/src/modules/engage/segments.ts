import type { EducationLevel, Prisma } from '@prisma/client';
import {
  CONTENT_LOCALES,
  type ContentLocale,
  pickLocalized,
} from '../../common/localized';

/** Audience rules. Every rule that is set must match (AND). */
export type SegmentRules = {
  levels?: EducationLevel[];
  examIds?: string[];
  plan?: 'FREE' | 'PREMIUM';
  language?: ContentLocale;
  activeWithinDays?: number;
  inactiveForDays?: number;
  /** MINOR = known to be under 18, ADULT = known 18+. Learners with no birth year match neither. */
  ageGroup?: 'MINOR' | 'ADULT';
};

const DAY = 86_400_000;
const PREMIUM_STATUSES = ['ACTIVE', 'TRIAL', 'PAST_DUE'] as const;

/** Learners who can receive anything: not deleted, banned or suspended. */
export const REACHABLE: Prisma.UserWhereInput = {
  deletedAt: null,
  isActive: true,
  isSuspended: false,
  bannedAt: null,
};

/**
 * Turns rules into a Prisma filter. `levelExamIds` are the exam ids for the
 * chosen levels (looked up by the caller), matched against the learner's
 * chosen exams like `examIds`.
 */
export function segmentWhere(
  rules: SegmentRules,
  now: Date,
  levelExamIds: string[] = [],
): Prisma.UserWhereInput {
  const and: Prisma.UserWhereInput[] = [REACHABLE];
  const examIds = [...new Set([...(rules.examIds ?? []), ...levelExamIds])];
  if (rules.examIds?.length || rules.levels?.length) {
    and.push({
      preference: {
        is: {
          preferredExamIds: { hasSome: examIds.length ? examIds : ['-none-'] },
        },
      },
    });
  }
  const premium: Prisma.UserWhereInput = {
    subscriptions: {
      some: { status: { in: [...PREMIUM_STATUSES] }, endsAt: { gt: now } },
    },
  };
  if (rules.plan === 'PREMIUM') and.push(premium);
  if (rules.plan === 'FREE') and.push({ NOT: premium });
  if (rules.language === 'ml')
    and.push({
      OR: [{ locale: 'ml' }, { preference: { is: { preferMalayalam: true } } }],
    });
  if (rules.language === 'hi') and.push({ locale: 'hi' });
  if (rules.language === 'en') {
    and.push(
      { locale: 'en' },
      { NOT: { preference: { is: { preferMalayalam: true } } } },
    );
  }
  if (rules.activeWithinDays)
    and.push({
      lastLoginAt: {
        gte: new Date(now.getTime() - rules.activeWithinDays * DAY),
      },
    });
  if (rules.inactiveForDays) {
    const cutoff = new Date(now.getTime() - rules.inactiveForDays * DAY);
    and.push({
      OR: [
        { lastLoginAt: { lt: cutoff } },
        { lastLoginAt: null, createdAt: { lt: cutoff } },
      ],
    });
  }
  const adultBy = now.getUTCFullYear() - 18;
  if (rules.ageGroup === 'MINOR')
    and.push({ preference: { is: { birthYear: { gt: adultBy } } } });
  if (rules.ageGroup === 'ADULT')
    and.push({ preference: { is: { birthYear: { lte: adultBy } } } });
  return { AND: and };
}

/** Under 18, or age unknown: DPDP child protections apply. */
export function isChild(
  birthYear: number | null | undefined,
  now = new Date(),
) {
  if (!birthYear) return true;
  return now.getUTCFullYear() - birthYear < 18;
}

/** The learner's language for push and email text. */
export function userLocale(u: {
  locale?: string | null;
  preference?: { preferMalayalam?: boolean } | null;
}): ContentLocale {
  if (u.preference?.preferMalayalam) return 'ml';
  return (CONTENT_LOCALES as readonly string[]).includes(u.locale ?? '')
    ? (u.locale as ContentLocale)
    : 'en';
}

/** Fills {{name}} and drops unknown variables. */
export function renderText(template: string, vars: { name?: string | null }) {
  return template
    .replace(/\{\{\s*name\s*\}\}/g, vars.name?.trim() || 'Learner')
    .replace(/\{\{\s*[a-zA-Z_]+\s*\}\}/g, '')
    .trim();
}

export type CampaignContent = {
  title: Record<string, string>;
  body: Record<string, string>;
};

export function renderFor(
  content: CampaignContent,
  locale: ContentLocale,
  name?: string | null,
) {
  return {
    title: renderText(pickLocalized(content.title, locale), { name }),
    body: renderText(pickLocalized(content.body, locale), { name }),
  };
}

/** Every language rendered, for in-app notifications the app localizes itself. */
export function renderAll(content: CampaignContent, name?: string | null) {
  const out = {
    title: {} as Record<string, string>,
    body: {} as Record<string, string>,
  };
  for (const l of CONTENT_LOCALES) {
    if (content.title[l]?.trim())
      out.title[l] = renderText(content.title[l], { name });
    if (content.body[l]?.trim())
      out.body[l] = renderText(content.body[l], { name });
  }
  return out;
}
