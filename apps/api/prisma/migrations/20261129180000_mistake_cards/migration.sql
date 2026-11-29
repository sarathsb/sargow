-- CreateTable
CREATE TABLE "mistake_cards" (
    "user_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "stage" INTEGER NOT NULL DEFAULT 0,
    "due_on" DATE NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mistake_cards_pkey" PRIMARY KEY ("user_id","question_id")
);

-- CreateIndex
CREATE INDEX "mistake_cards_user_id_resolved_at_due_on_idx" ON "mistake_cards"("user_id", "resolved_at", "due_on");

-- AddForeignKey
ALTER TABLE "mistake_cards" ADD CONSTRAINT "mistake_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mistake_cards" ADD CONSTRAINT "mistake_cards_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: questions already answered wrong on platform quizzes.
INSERT INTO "mistake_cards" ("user_id", "question_id", "due_on", "updated_at")
SELECT DISTINCT a."user_id", aa."question_id", CURRENT_DATE, CURRENT_TIMESTAMP
FROM "attempt_answers" aa
JOIN "attempts" a ON a."id" = aa."attempt_id"
JOIN "quizzes" q ON q."id" = a."quiz_id"
WHERE aa."isCorrect" = false
  AND cardinality(aa."selected_keys") > 0
  AND a."scheduled_assessment_id" IS NULL
  AND q."organization_id" IS NULL
  AND a."status" IN ('SUBMITTED', 'AUTO_SUBMITTED')
ON CONFLICT DO NOTHING;
