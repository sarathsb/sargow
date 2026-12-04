-- One open report per learner per question. Partial, so a closed report can be followed by a new one.
CREATE UNIQUE INDEX "reports_one_open_per_question"
  ON "reports" ("reporter_id", "question_id")
  WHERE "status" IN ('OPEN', 'IN_REVIEW') AND "question_id" IS NOT NULL;
