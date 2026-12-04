-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "exam_date" DATE,
ADD COLUMN     "key_status" TEXT,
ADD COLUMN     "key_url" TEXT,
ADD COLUMN     "paper_code" TEXT,
ADD COLUMN     "paper_question_no" INTEGER,
ADD COLUMN     "paper_url" TEXT;

-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN     "district" TEXT;

