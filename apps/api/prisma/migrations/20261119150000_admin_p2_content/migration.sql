-- AlterTable
ALTER TABLE "blogs" ADD COLUMN     "canonical_url" TEXT;

-- AlterTable
ALTER TABLE "feed_items" ADD COLUMN     "scheduled_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "text_hash" TEXT;

-- AlterTable
ALTER TABLE "study_materials" ADD COLUMN     "scheduled_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "questions_text_hash_idx" ON "questions"("text_hash");

