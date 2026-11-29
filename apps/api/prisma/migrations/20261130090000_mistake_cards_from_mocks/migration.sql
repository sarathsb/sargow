-- Backfill: questions already answered wrong on mock tests.
INSERT INTO "mistake_cards" ("user_id", "question_id", "due_on", "updated_at")
SELECT DISTINCT a."user_id", aa."question_id", CURRENT_DATE, CURRENT_TIMESTAMP
FROM "attempt_answers" aa
JOIN "attempts" a ON a."id" = aa."attempt_id"
WHERE a."mock_test_id" IS NOT NULL
  AND aa."isCorrect" = false
  AND cardinality(aa."selected_keys") > 0
  AND a."scheduled_assessment_id" IS NULL
  AND a."status" IN ('SUBMITTED', 'AUTO_SUBMITTED')
ON CONFLICT DO NOTHING;
