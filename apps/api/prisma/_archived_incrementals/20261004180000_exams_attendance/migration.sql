-- Phase 4 + 5: ScheduledAssessment + Attendance (incremental)

CREATE TYPE "ScheduledAssessmentStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'LIVE', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "AttendanceSessionStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');
CREATE TYPE "AttendanceMark" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

ALTER TABLE "quizzes" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
CREATE INDEX IF NOT EXISTS "quizzes_organization_id_status_idx" ON "quizzes"("organization_id", "status");

DO $$ BEGIN
  ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "attempts" ADD COLUMN IF NOT EXISTS "scheduled_assessment_id" UUID;
CREATE INDEX IF NOT EXISTS "attempts_scheduled_assessment_id_idx" ON "attempts"("scheduled_assessment_id");

CREATE TABLE "scheduled_assessments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "course_id" UUID,
    "quiz_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "instructions" TEXT,
    "status" "ScheduledAssessmentStatus" NOT NULL DEFAULT 'DRAFT',
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "duration_sec" INTEGER NOT NULL,
    "max_attempts" INTEGER NOT NULL DEFAULT 1,
    "show_results_mode" TEXT NOT NULL DEFAULT 'AFTER_SUBMIT',
    "staff_profile_id" UUID,
    "created_by_user_id" UUID NOT NULL,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "scheduled_assessments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "scheduled_assessments_organization_id_status_idx" ON "scheduled_assessments"("organization_id", "status");
CREATE INDEX "scheduled_assessments_organization_id_batch_id_idx" ON "scheduled_assessments"("organization_id", "batch_id");
CREATE INDEX "scheduled_assessments_organization_id_starts_at_idx" ON "scheduled_assessments"("organization_id", "starts_at");

CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "session_date" DATE NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'Regular',
    "status" "AttendanceSessionStatus" NOT NULL DEFAULT 'OPEN',
    "taken_by_user_id" UUID,
    "taken_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attendance_sessions_organization_id_batch_id_session_date_title_key" ON "attendance_sessions"("organization_id", "batch_id", "session_date", "title");
CREATE INDEX "attendance_sessions_organization_id_batch_id_session_date_idx" ON "attendance_sessions"("organization_id", "batch_id", "session_date");

CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "mark" "AttendanceMark" NOT NULL,
    "remarks" TEXT,
    "marked_by_user_id" UUID,
    "marked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attendance_records_session_id_student_profile_id_key" ON "attendance_records"("session_id", "student_profile_id");
CREATE INDEX "attendance_records_organization_id_student_profile_id_idx" ON "attendance_records"("organization_id", "student_profile_id");
CREATE INDEX "attendance_records_organization_id_session_id_idx" ON "attendance_records"("organization_id", "session_id");

ALTER TABLE "scheduled_assessments" ADD CONSTRAINT "scheduled_assessments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "scheduled_assessments" ADD CONSTRAINT "scheduled_assessments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scheduled_assessments" ADD CONSTRAINT "scheduled_assessments_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "scheduled_assessments" ADD CONSTRAINT "scheduled_assessments_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scheduled_assessments" ADD CONSTRAINT "scheduled_assessments_staff_profile_id_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "scheduled_assessments" ADD CONSTRAINT "scheduled_assessments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DO $$ BEGIN
  ALTER TABLE "attempts" ADD CONSTRAINT "attempts_scheduled_assessment_id_fkey" FOREIGN KEY ("scheduled_assessment_id") REFERENCES "scheduled_assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_taken_by_user_id_fkey" FOREIGN KEY ("taken_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_marked_by_user_id_fkey" FOREIGN KEY ("marked_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
