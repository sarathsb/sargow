-- CreateEnum
CREATE TYPE "StudyPlanStatus" AS ENUM ('ACTIVE', 'PAUSED', 'DONE');

-- CreateEnum
CREATE TYPE "StudyPlanBreakKind" AS ENUM ('PRACTICAL', 'MODEL_EXAM', 'STUDY_LEAVE', 'VACATION');

-- AlterTable
ALTER TABLE "planner_items" ADD COLUMN     "duration_min" INTEGER,
ADD COLUMN     "plan_id" UUID;

-- CreateTable
CREATE TABLE "study_plans" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "status" "StudyPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "weekday_hours" DOUBLE PRECISION NOT NULL,
    "holiday_hours" DOUBLE PRECISION NOT NULL,
    "saturday_holiday" BOOLEAN NOT NULL DEFAULT false,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plan_subjects" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "confidence" INTEGER NOT NULL DEFAULT 3,
    "exam_date" DATE,

    CONSTRAINT "study_plan_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plan_breaks" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "kind" "StudyPlanBreakKind" NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,

    CONSTRAINT "study_plan_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "study_plans_user_id_key" ON "study_plans"("user_id");

-- CreateIndex
CREATE INDEX "study_plans_exam_id_idx" ON "study_plans"("exam_id");

-- CreateIndex
CREATE UNIQUE INDEX "study_plan_subjects_plan_id_subject_id_key" ON "study_plan_subjects"("plan_id", "subject_id");

-- CreateIndex
CREATE INDEX "study_plan_breaks_plan_id_idx" ON "study_plan_breaks"("plan_id");

-- CreateIndex
CREATE INDEX "planner_items_plan_id_idx" ON "planner_items"("plan_id");

-- AddForeignKey
ALTER TABLE "planner_items" ADD CONSTRAINT "planner_items_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan_subjects" ADD CONSTRAINT "study_plan_subjects_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan_subjects" ADD CONSTRAINT "study_plan_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan_breaks" ADD CONSTRAINT "study_plan_breaks_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

