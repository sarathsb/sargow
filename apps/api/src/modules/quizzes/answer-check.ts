import type { SubmitAnswer } from './quizzes.service';

/**
 * Instant feedback: an answer the learner has checked is locked. The lock is
 * `attemptAnswer.isCorrect` being set while the attempt is still running.
 */
export type SavedRow = {
  questionId: string;
  selectedKeys: string[];
  markedForReview: boolean;
  isCorrect: boolean | null;
};

/** Institute and scheduled papers keep their keys until they are over. */
export function allowsInstantFeedback(
  quiz: { organizationId: string | null },
  attempt: { scheduledAssessmentId: string | null },
) {
  return !quiz.organizationId && !attempt.scheduledAssessmentId;
}

/** What gets scored: locked answers come from the database, never the phone. */
export function mergeLocked(
  answers: SubmitAnswer[],
  saved: SavedRow[],
): SubmitAnswer[] {
  const locked = new Map(
    saved.filter((s) => s.isCorrect != null).map((s) => [s.questionId, s]),
  );
  const merged = answers.map((a) => {
    const row = locked.get(a.questionId);
    return row ? { ...a, selectedKeys: row.selectedKeys } : a;
  });
  const sent = new Set(answers.map((a) => a.questionId));
  for (const row of locked.values()) {
    if (sent.has(row.questionId)) continue;
    merged.push({
      questionId: row.questionId,
      selectedKeys: row.selectedKeys,
      markedForReview: row.markedForReview,
    });
  }
  return merged;
}
