-- CreateTable
CREATE TABLE "offline_packs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "question_ids" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempt_id" UUID,

    CONSTRAINT "offline_packs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "offline_packs_attempt_id_key" ON "offline_packs"("attempt_id");

-- CreateIndex
CREATE INDEX "offline_packs_user_id_quiz_id_idx" ON "offline_packs"("user_id", "quiz_id");

-- CreateIndex
CREATE INDEX "offline_packs_expires_at_idx" ON "offline_packs"("expires_at");

-- AddForeignKey
ALTER TABLE "offline_packs" ADD CONSTRAINT "offline_packs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offline_packs" ADD CONSTRAINT "offline_packs_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offline_packs" ADD CONSTRAINT "offline_packs_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

