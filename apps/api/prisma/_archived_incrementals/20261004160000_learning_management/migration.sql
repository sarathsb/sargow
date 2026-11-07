-- Phase 3: Institute learning management (incremental)

DO $$ BEGIN
  CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MediaType" AS ENUM ('PDF', 'IMAGE', 'VIDEO', 'AUDIO', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TYPE "LearningContentType" AS ENUM ('PDF', 'DOCUMENT', 'IMAGE', 'VIDEO_URL', 'EXTERNAL_LINK', 'TEXT');
CREATE TYPE "LearningTargetScope" AS ENUM ('ORGANIZATION', 'BRANCH', 'COURSE', 'BATCH', 'STUDENT');
CREATE TYPE "AssignmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED');
CREATE TYPE "SubmissionStatus" AS ENUM ('NOT_STARTED', 'SUBMITTED', 'LATE', 'GRADED', 'RETURNED');

CREATE TABLE IF NOT EXISTS "media_assets" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "type" "MediaType" NOT NULL DEFAULT 'OTHER',
    "checksum" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "media_assets_key_key" ON "media_assets"("key");

ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "url" TEXT;
ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "original_name" TEXT;
ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "created_by_user_id" UUID;

CREATE INDEX IF NOT EXISTS "media_assets_organization_id_created_at_idx" ON "media_assets"("organization_id", "created_at");

DO $$ BEGIN
  ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE "learning_materials" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "subject" TEXT,
    "topic" TEXT,
    "content_type" "LearningContentType" NOT NULL,
    "body_text" TEXT,
    "external_url" TEXT,
    "thumbnail_url" TEXT,
    "media_asset_id" UUID,
    "staff_profile_id" UUID,
    "created_by_user_id" UUID NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "learning_materials_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "learning_materials_organization_id_status_idx" ON "learning_materials"("organization_id", "status");
CREATE INDEX "learning_materials_organization_id_created_at_idx" ON "learning_materials"("organization_id", "created_at");

CREATE TABLE "learning_material_targets" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "scope" "LearningTargetScope" NOT NULL,
    "branch_id" UUID,
    "course_id" UUID,
    "batch_id" UUID,
    "student_profile_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "learning_material_targets_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "learning_material_targets_organization_id_material_id_idx" ON "learning_material_targets"("organization_id", "material_id");
CREATE INDEX "learning_material_targets_organization_id_scope_idx" ON "learning_material_targets"("organization_id", "scope");
CREATE INDEX "learning_material_targets_batch_id_idx" ON "learning_material_targets"("batch_id");
CREATE INDEX "learning_material_targets_student_profile_id_idx" ON "learning_material_targets"("student_profile_id");

CREATE TABLE "assignments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "instructions" TEXT,
    "due_at" TIMESTAMP(3) NOT NULL,
    "max_marks" INTEGER NOT NULL DEFAULT 100,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'DRAFT',
    "media_asset_id" UUID,
    "staff_profile_id" UUID,
    "created_by_user_id" UUID NOT NULL,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "assignments_organization_id_status_idx" ON "assignments"("organization_id", "status");
CREATE INDEX "assignments_organization_id_batch_id_idx" ON "assignments"("organization_id", "batch_id");
CREATE INDEX "assignments_organization_id_due_at_idx" ON "assignments"("organization_id", "due_at");

CREATE TABLE "assignment_submissions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "text_answer" TEXT,
    "media_asset_id" UUID,
    "submitted_at" TIMESTAMP(3),
    "marks_awarded" INTEGER,
    "remarks" TEXT,
    "graded_by_user_id" UUID,
    "graded_at" TIMESTAMP(3),
    "returned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "assignment_submissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "assignment_submissions_assignment_id_student_profile_id_key" ON "assignment_submissions"("assignment_id", "student_profile_id");
CREATE INDEX "assignment_submissions_organization_id_assignment_id_idx" ON "assignment_submissions"("organization_id", "assignment_id");
CREATE INDEX "assignment_submissions_organization_id_student_profile_id_idx" ON "assignment_submissions"("organization_id", "student_profile_id");
CREATE INDEX "assignment_submissions_organization_id_status_idx" ON "assignment_submissions"("organization_id", "status");

ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_staff_profile_id_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "learning_material_targets" ADD CONSTRAINT "learning_material_targets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_material_targets" ADD CONSTRAINT "learning_material_targets_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "learning_materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_material_targets" ADD CONSTRAINT "learning_material_targets_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_material_targets" ADD CONSTRAINT "learning_material_targets_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_material_targets" ADD CONSTRAINT "learning_material_targets_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_material_targets" ADD CONSTRAINT "learning_material_targets_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "assignments" ADD CONSTRAINT "assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_staff_profile_id_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_graded_by_user_id_fkey" FOREIGN KEY ("graded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
