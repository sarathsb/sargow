-- CreateEnum
CREATE TYPE "CourseLessonKind" AS ENUM ('MATERIAL', 'QUIZ', 'MOCK_TEST', 'LIVE_SESSION', 'VIDEO');

-- CreateEnum
CREATE TYPE "CourseEnrollmentSource" AS ENUM ('PURCHASE', 'PLAN', 'ADMIN');

-- CreateEnum
CREATE TYPE "CourseEnrollmentStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- AlterTable
ALTER TABLE "mock_test_questions" ADD COLUMN     "section_id" UUID;

-- AlterTable
ALTER TABLE "mock_tests" ADD COLUMN     "build_rules" JSONB,
ADD COLUMN     "closes_at" TIMESTAMP(3),
ADD COLUMN     "opens_at" TIMESTAMP(3),
ADD COLUMN     "scheduled_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "quiz_questions" ADD COLUMN     "section_id" UUID;

-- AlterTable
ALTER TABLE "quizzes" ADD COLUMN     "build_rules" JSONB,
ADD COLUMN     "closes_at" TIMESTAMP(3),
ADD COLUMN     "opens_at" TIMESTAMP(3),
ADD COLUMN     "scheduled_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "leaderboard_hidden" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "assessment_sections" (
    "id" UUID NOT NULL,
    "quiz_id" UUID,
    "mock_test_id" UUID,
    "title" JSONB NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "duration_sec" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assessment_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_courses" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "description" JSONB,
    "exam_id" UUID,
    "level" TEXT,
    "cover_url" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "price_in_paise" INTEGER,
    "included_in_plan_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "published_at" TIMESTAMP(3),
    "scheduled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "catalog_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_course_modules" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "title" JSONB NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_course_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_course_lessons" (
    "id" UUID NOT NULL,
    "module_id" UUID NOT NULL,
    "title" JSONB NOT NULL,
    "kind" "CourseLessonKind" NOT NULL,
    "ref_id" UUID,
    "video_url" TEXT,
    "duration_min" INTEGER,
    "is_preview" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_course_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_cohorts" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_cohorts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_enrollments" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "cohort_id" UUID,
    "user_id" UUID NOT NULL,
    "source" "CourseEnrollmentSource" NOT NULL,
    "status" "CourseEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "payment_id" UUID,
    "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assessment_sections_quiz_id_idx" ON "assessment_sections"("quiz_id");

-- CreateIndex
CREATE INDEX "assessment_sections_mock_test_id_idx" ON "assessment_sections"("mock_test_id");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_courses_slug_key" ON "catalog_courses"("slug");

-- CreateIndex
CREATE INDEX "catalog_courses_status_idx" ON "catalog_courses"("status");

-- CreateIndex
CREATE INDEX "catalog_course_modules_course_id_sort_order_idx" ON "catalog_course_modules"("course_id", "sort_order");

-- CreateIndex
CREATE INDEX "catalog_course_lessons_module_id_sort_order_idx" ON "catalog_course_lessons"("module_id", "sort_order");

-- CreateIndex
CREATE INDEX "course_cohorts_course_id_starts_at_idx" ON "course_cohorts"("course_id", "starts_at");

-- CreateIndex
CREATE INDEX "course_enrollments_cohort_id_idx" ON "course_enrollments"("cohort_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_enrollments_course_id_user_id_key" ON "course_enrollments"("course_id", "user_id");

-- AddForeignKey
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "assessment_sections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_test_questions" ADD CONSTRAINT "mock_test_questions_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "assessment_sections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_sections" ADD CONSTRAINT "assessment_sections_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_sections" ADD CONSTRAINT "assessment_sections_mock_test_id_fkey" FOREIGN KEY ("mock_test_id") REFERENCES "mock_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_courses" ADD CONSTRAINT "catalog_courses_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_course_modules" ADD CONSTRAINT "catalog_course_modules_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "catalog_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_course_lessons" ADD CONSTRAINT "catalog_course_lessons_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "catalog_course_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_cohorts" ADD CONSTRAINT "course_cohorts_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "catalog_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "catalog_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_cohort_id_fkey" FOREIGN KEY ("cohort_id") REFERENCES "course_cohorts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

