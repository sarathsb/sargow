-- CreateEnum
CREATE TYPE "FamilyLinkStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "FamilyLinkSource" AS ENUM ('INVITE', 'CENTRE');

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "exam_id" UUID;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "parental_consent_at" TIMESTAMP(3),
ADD COLUMN     "parental_consent_by_user_id" UUID;

-- CreateTable
CREATE TABLE "family_links" (
    "id" UUID NOT NULL,
    "parent_user_id" UUID NOT NULL,
    "student_user_id" UUID NOT NULL,
    "relationship" TEXT,
    "status" "FamilyLinkStatus" NOT NULL DEFAULT 'PENDING',
    "source" "FamilyLinkSource" NOT NULL,
    "source_organization_id" UUID,
    "consent_at" TIMESTAMP(3),
    "consent_version" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "family_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_invites" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "student_user_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "used_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_study_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "active_seconds" INTEGER NOT NULL DEFAULT 0,
    "quizzes_done" INTEGER NOT NULL DEFAULT 0,
    "questions_answered" INTEGER NOT NULL DEFAULT 0,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "tasks_due" INTEGER NOT NULL DEFAULT 0,
    "tasks_done" INTEGER NOT NULL DEFAULT 0,
    "topic_ids" TEXT[],
    "weak_topic_ids" TEXT[],
    "last_activity_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "daily_study_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "family_links_student_user_id_status_idx" ON "family_links"("student_user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "family_links_parent_user_id_student_user_id_key" ON "family_links"("parent_user_id", "student_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "family_invites_code_key" ON "family_invites"("code");

-- CreateIndex
CREATE INDEX "family_invites_student_user_id_idx" ON "family_invites"("student_user_id");

-- CreateIndex
CREATE INDEX "daily_study_logs_date_idx" ON "daily_study_logs"("date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_study_logs_user_id_date_key" ON "daily_study_logs"("user_id", "date");

-- CreateIndex
CREATE INDEX "courses_exam_id_idx" ON "courses"("exam_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_parental_consent_by_user_id_fkey" FOREIGN KEY ("parental_consent_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_links" ADD CONSTRAINT "family_links_parent_user_id_fkey" FOREIGN KEY ("parent_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_links" ADD CONSTRAINT "family_links_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_links" ADD CONSTRAINT "family_links_source_organization_id_fkey" FOREIGN KEY ("source_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_invites" ADD CONSTRAINT "family_invites_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_invites" ADD CONSTRAINT "family_invites_used_by_user_id_fkey" FOREIGN KEY ("used_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_study_logs" ADD CONSTRAINT "daily_study_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: centre-managed parent links become family links (active, no consent yet)
INSERT INTO "family_links" ("id", "parent_user_id", "student_user_id", "relationship", "status", "source", "source_organization_id", "consent_at", "created_at", "updated_at")
SELECT DISTINCT ON (psl."parent_user_id", sp."user_id")
  gen_random_uuid(), psl."parent_user_id", sp."user_id", psl."relationship", 'ACTIVE'::"FamilyLinkStatus", 'CENTRE'::"FamilyLinkSource", psl."organization_id", NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "parent_student_links" psl
JOIN "student_profiles" sp ON sp."id" = psl."student_profile_id"
WHERE psl."status" = 'ACTIVE'
ORDER BY psl."parent_user_id", sp."user_id", psl."created_at"
ON CONFLICT ("parent_user_id", "student_user_id") DO NOTHING;
