-- AlterTable
ALTER TABLE "planner_items" ADD COLUMN     "title_ml" TEXT;

-- AlterTable
ALTER TABLE "study_plans" ADD COLUMN     "replanned_at" TIMESTAMP(3),
ADD COLUMN     "replanned_missed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rest_day" INTEGER;

