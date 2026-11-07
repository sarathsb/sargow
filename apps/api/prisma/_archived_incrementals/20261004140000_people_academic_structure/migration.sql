-- Phase 2: People + academic structure (incremental)

CREATE TYPE "CourseStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');
CREATE TYPE "BatchStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'COMPLETED', 'DROPPED', 'ARCHIVED');
CREATE TYPE "StaffStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');
CREATE TYPE "BatchAssignmentStatus" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "ParentLinkStatus" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "duration" TEXT,
    "status" "CourseStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "courses_organization_id_code_key" ON "courses"("organization_id", "code");
CREATE INDEX "courses_organization_id_status_idx" ON "courses"("organization_id", "status");

CREATE TABLE "batches" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "start_date" DATE,
    "end_date" DATE,
    "capacity" INTEGER,
    "status" "BatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "batches_organization_id_code_key" ON "batches"("organization_id", "code");
CREATE INDEX "batches_organization_id_status_idx" ON "batches"("organization_id", "status");
CREATE INDEX "batches_organization_id_course_id_idx" ON "batches"("organization_id", "course_id");
CREATE INDEX "batches_organization_id_branch_id_idx" ON "batches"("organization_id", "branch_id");
CREATE INDEX "batches_organization_id_academic_year_id_idx" ON "batches"("organization_id", "academic_year_id");

CREATE TABLE "staff_profiles" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "membership_id" UUID,
    "employee_id" TEXT,
    "designation" TEXT,
    "branch_id" UUID,
    "joining_date" DATE,
    "phone" TEXT,
    "status" "StaffStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "staff_profiles_membership_id_key" ON "staff_profiles"("membership_id");
CREATE UNIQUE INDEX "staff_profiles_organization_id_user_id_key" ON "staff_profiles"("organization_id", "user_id");
CREATE UNIQUE INDEX "staff_profiles_organization_id_employee_id_key" ON "staff_profiles"("organization_id", "employee_id");
CREATE INDEX "staff_profiles_organization_id_status_idx" ON "staff_profiles"("organization_id", "status");

CREATE TABLE "student_profiles" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "membership_id" UUID,
    "student_code" TEXT,
    "admission_number" TEXT,
    "branch_id" UUID,
    "course_id" UUID,
    "academic_year_id" UUID,
    "date_of_birth" DATE,
    "phone" TEXT,
    "address" TEXT,
    "photo_url" TEXT,
    "admission_date" DATE,
    "status" "StudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "student_profiles_membership_id_key" ON "student_profiles"("membership_id");
CREATE UNIQUE INDEX "student_profiles_organization_id_user_id_key" ON "student_profiles"("organization_id", "user_id");
CREATE UNIQUE INDEX "student_profiles_organization_id_student_code_key" ON "student_profiles"("organization_id", "student_code");
CREATE UNIQUE INDEX "student_profiles_organization_id_admission_number_key" ON "student_profiles"("organization_id", "admission_number");
CREATE INDEX "student_profiles_organization_id_status_idx" ON "student_profiles"("organization_id", "status");
CREATE INDEX "student_profiles_organization_id_course_id_idx" ON "student_profiles"("organization_id", "course_id");

CREATE TABLE "batch_teachers" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "status" "BatchAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "batch_teachers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "batch_teachers_batch_id_staff_profile_id_key" ON "batch_teachers"("batch_id", "staff_profile_id");
CREATE INDEX "batch_teachers_organization_id_batch_id_idx" ON "batch_teachers"("organization_id", "batch_id");
CREATE INDEX "batch_teachers_organization_id_staff_profile_id_idx" ON "batch_teachers"("organization_id", "staff_profile_id");

CREATE TABLE "batch_enrollments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "status" "BatchAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "batch_enrollments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "batch_enrollments_batch_id_student_profile_id_key" ON "batch_enrollments"("batch_id", "student_profile_id");
CREATE INDEX "batch_enrollments_organization_id_batch_id_idx" ON "batch_enrollments"("organization_id", "batch_id");
CREATE INDEX "batch_enrollments_organization_id_student_profile_id_idx" ON "batch_enrollments"("organization_id", "student_profile_id");

CREATE TABLE "parent_student_links" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "parent_user_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "relationship" TEXT,
    "status" "ParentLinkStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "parent_student_links_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "parent_student_links_organization_id_parent_user_id_student_profile_id_key" ON "parent_student_links"("organization_id", "parent_user_id", "student_profile_id");
CREATE INDEX "parent_student_links_organization_id_parent_user_id_idx" ON "parent_student_links"("organization_id", "parent_user_id");
CREATE INDEX "parent_student_links_organization_id_student_profile_id_idx" ON "parent_student_links"("organization_id", "student_profile_id");

ALTER TABLE "courses" ADD CONSTRAINT "courses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "batches" ADD CONSTRAINT "batches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "batches" ADD CONSTRAINT "batches_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "batches" ADD CONSTRAINT "batches_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "batches" ADD CONSTRAINT "batches_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "organization_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "organization_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "batch_teachers" ADD CONSTRAINT "batch_teachers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "batch_teachers" ADD CONSTRAINT "batch_teachers_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "batch_teachers" ADD CONSTRAINT "batch_teachers_staff_profile_id_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "batch_enrollments" ADD CONSTRAINT "batch_enrollments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "batch_enrollments" ADD CONSTRAINT "batch_enrollments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "batch_enrollments" ADD CONSTRAINT "batch_enrollments_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_parent_user_id_fkey" FOREIGN KEY ("parent_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "parent_student_links" ADD CONSTRAINT "parent_student_links_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
