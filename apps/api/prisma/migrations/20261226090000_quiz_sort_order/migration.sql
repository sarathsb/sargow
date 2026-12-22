-- Admin-chosen quiz order. Existing quizzes keep today's learner order
-- (newest published first), then get distinct positions.
ALTER TABLE "quizzes" ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;

UPDATE "quizzes" q SET "sort_order" = r.pos
FROM (
  SELECT id, ROW_NUMBER() OVER (ORDER BY published_at DESC NULLS LAST, created_at DESC, id) AS pos
  FROM "quizzes"
) r
WHERE q.id = r.id;

CREATE INDEX "quizzes_sort_order_idx" ON "quizzes"("sort_order");
