-- CreateEnum
CREATE TYPE "ExamNoticeKind" AS ENUM ('APPLY_LAST', 'EXAM', 'RESULT');

-- AlterEnum
ALTER TYPE "MaterialKind" ADD VALUE 'FORMULA_SHEET';

-- AlterTable
ALTER TABLE "mock_tests" ADD COLUMN     "paper_type" TEXT,
ADD COLUMN     "paper_year" INTEGER;

-- CreateTable
CREATE TABLE "exam_notices" (
    "id" UUID NOT NULL,
    "exam_id" UUID,
    "kind" "ExamNoticeKind" NOT NULL,
    "title" JSONB NOT NULL,
    "date" DATE NOT NULL,
    "source_url" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_notice_follows" (
    "user_id" UUID NOT NULL,
    "notice_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_notice_follows_pkey" PRIMARY KEY ("user_id","notice_id")
);

-- CreateIndex
CREATE INDEX "exam_notices_status_date_idx" ON "exam_notices"("status", "date");

-- CreateIndex
CREATE INDEX "exam_notice_follows_notice_id_idx" ON "exam_notice_follows"("notice_id");

-- AddForeignKey
ALTER TABLE "exam_notices" ADD CONSTRAINT "exam_notices_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_notice_follows" ADD CONSTRAINT "exam_notice_follows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_notice_follows" ADD CONSTRAINT "exam_notice_follows_notice_id_fkey" FOREIGN KEY ("notice_id") REFERENCES "exam_notices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

