-- Phase 7: Institute announcements + notification extensions

CREATE TYPE "AnnouncementAudience" AS ENUM ('ALL_MEMBERS', 'BATCH', 'COURSE', 'ROLE');
CREATE TYPE "AnnouncementStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "NotificationKind" AS ENUM ('GENERAL', 'ANNOUNCEMENT', 'EXAM_REMINDER', 'FEE_REMINDER', 'RESULT', 'ATTENDANCE', 'SYSTEM');

ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "announcement_id" UUID;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "kind" "NotificationKind" NOT NULL DEFAULT 'GENERAL';
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "related_entity_type" TEXT;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "related_entity_id" TEXT;

-- Prefer IN_APP default for institute notifications going forward
ALTER TABLE "notifications" ALTER COLUMN "channel" SET DEFAULT 'IN_APP';

CREATE INDEX IF NOT EXISTS "notifications_organization_id_created_at_idx" ON "notifications"("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "notifications_kind_scheduled_at_idx" ON "notifications"("kind", "scheduled_at");

CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" "AnnouncementAudience" NOT NULL DEFAULT 'ALL_MEMBERS',
    "batch_id" UUID,
    "course_id" UUID,
    "role_target" "OrganizationMemberRole",
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
    "publish_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "announcements_organization_id_status_created_at_idx" ON "announcements"("organization_id", "status", "created_at");
CREATE INDEX "announcements_organization_id_publish_at_idx" ON "announcements"("organization_id", "publish_at");

ALTER TABLE "announcements" ADD CONSTRAINT "announcements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DO $$ BEGIN
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
