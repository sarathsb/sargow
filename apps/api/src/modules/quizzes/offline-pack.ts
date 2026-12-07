/**
 * Offline chapter quizzes (BR-19). The app downloads a pack of questions
 * (never the key), the learner answers without a network, and the answers
 * come back once to be scored here. No instant feedback offline.
 */
export const OFFLINE_PACK_DAYS = 30;

/** Unused, unexpired packs one learner may hold at a time. */
export const MAX_OFFLINE_PACKS = 30;

type OfflineQuiz = {
  organizationId: string | null;
  isDaily: boolean;
  opensAt: Date | null;
  closesAt: Date | null;
};

/** Why a quiz cannot be downloaded, or null when it can. */
export function offlineRefusal(quiz: OfflineQuiz, now = new Date()) {
  if (quiz.organizationId) return 'Institute papers cannot be downloaded';
  if (quiz.isDaily) return 'The daily quiz cannot be downloaded';
  if (quiz.closesAt) return 'Tests with a closing time cannot be downloaded';
  if (quiz.opensAt && now < quiz.opensAt) return 'This quiz is not open yet';
  return null;
}

function validDate(raw: string | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function clamp(d: Date, min: Date, max: Date) {
  return new Date(
    Math.min(Math.max(d.getTime(), min.getTime()), max.getTime()),
  );
}

/**
 * When the learner says they played, kept between the download and now, so a
 * phone clock can't move an attempt outside that span.
 */
export function offlineTiming(
  packCreatedAt: Date,
  now: Date,
  client: { startedAt?: string; finishedAt?: string; timeTakenSec?: number },
) {
  const finishedAt = clamp(
    validDate(client.finishedAt) ?? now,
    packCreatedAt,
    now,
  );
  const startedAt = clamp(
    validDate(client.startedAt) ?? finishedAt,
    packCreatedAt,
    finishedAt,
  );
  const span = Math.floor((finishedAt.getTime() - startedAt.getTime()) / 1000);
  const timeTakenSec =
    client.timeTakenSec === undefined
      ? span
      : Math.min(Math.max(0, Math.floor(client.timeTakenSec)), span);
  return { startedAt, finishedAt, timeTakenSec };
}
