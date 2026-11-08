-- CreateEnum
CREATE TYPE "TeacherStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "LiveSessionKind" AS ENUM ('ONE_TO_ONE', 'GROUP', 'WEBINAR');

-- CreateEnum
CREATE TYPE "LiveSessionStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LiveBookingStatus" AS ENUM ('HOLD', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('NONE', 'PENDING', 'PROCESSED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('VISIBLE', 'HIDDEN');

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'LIVE_CLASS';

-- AlterEnum
ALTER TYPE "PaymentPurpose" ADD VALUE 'LIVE_CLASS';

-- CreateTable
CREATE TABLE "teacher_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "headline" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "qualifications" JSONB NOT NULL DEFAULT '[]',
    "experience_years" INTEGER NOT NULL DEFAULT 0,
    "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "levels" "EducationLevel"[] DEFAULT ARRAY[]::"EducationLevel"[],
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "TeacherStatus" NOT NULL DEFAULT 'PENDING',
    "status_reason" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_user_id" UUID,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "buffer_minutes" INTEGER NOT NULL DEFAULT 10,
    "max_sessions_per_day" INTEGER NOT NULL DEFAULT 6,
    "rating_avg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teacher_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_availability" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,

    CONSTRAINT "teacher_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_time_off" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teacher_time_off_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_offerings" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "subject" TEXT,
    "duration_minutes" INTEGER NOT NULL,
    "price_in_paise" INTEGER NOT NULL,
    "is_trial" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teacher_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_sessions" (
    "id" UUID NOT NULL,
    "kind" "LiveSessionKind" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "host_user_id" UUID NOT NULL,
    "teacher_id" UUID,
    "exam_id" UUID,
    "subject" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "price_in_paise" INTEGER NOT NULL DEFAULT 0,
    "status" "LiveSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "room_id" TEXT NOT NULL,
    "created_by_user_id" UUID,
    "cancel_reason" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "live_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_bookings" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "student_user_id" UUID NOT NULL,
    "offering_id" UUID,
    "status" "LiveBookingStatus" NOT NULL,
    "price_in_paise" INTEGER NOT NULL,
    "hold_expires_at" TIMESTAMP(3),
    "payment_id" UUID,
    "refund_in_paise" INTEGER NOT NULL DEFAULT 0,
    "refund_status" "RefundStatus" NOT NULL DEFAULT 'NONE',
    "refund_reference" TEXT,
    "cancel_reason" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by_id" UUID,
    "reminded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "live_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_attendance" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "first_joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "join_count" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "live_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_reviews" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "student_user_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'VISIBLE',
    "teacher_reply" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teacher_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "teacher_profiles_user_id_key" ON "teacher_profiles"("user_id");

-- CreateIndex
CREATE INDEX "teacher_profiles_status_rating_avg_idx" ON "teacher_profiles"("status", "rating_avg");

-- CreateIndex
CREATE INDEX "teacher_availability_teacher_id_weekday_idx" ON "teacher_availability"("teacher_id", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "teacher_time_off_teacher_id_date_key" ON "teacher_time_off"("teacher_id", "date");

-- CreateIndex
CREATE INDEX "teacher_offerings_teacher_id_is_active_idx" ON "teacher_offerings"("teacher_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "live_sessions_room_id_key" ON "live_sessions"("room_id");

-- CreateIndex
CREATE INDEX "live_sessions_status_starts_at_idx" ON "live_sessions"("status", "starts_at");

-- CreateIndex
CREATE INDEX "live_sessions_host_user_id_starts_at_idx" ON "live_sessions"("host_user_id", "starts_at");

-- CreateIndex
CREATE INDEX "live_sessions_kind_status_starts_at_idx" ON "live_sessions"("kind", "status", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "live_bookings_payment_id_key" ON "live_bookings"("payment_id");

-- CreateIndex
CREATE INDEX "live_bookings_student_user_id_status_idx" ON "live_bookings"("student_user_id", "status");

-- CreateIndex
CREATE INDEX "live_bookings_status_hold_expires_at_idx" ON "live_bookings"("status", "hold_expires_at");

-- CreateIndex
CREATE INDEX "live_bookings_refund_status_idx" ON "live_bookings"("refund_status");

-- CreateIndex
CREATE UNIQUE INDEX "live_bookings_session_id_student_user_id_key" ON "live_bookings"("session_id", "student_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "live_attendance_session_id_user_id_key" ON "live_attendance"("session_id", "user_id");

-- CreateIndex
CREATE INDEX "teacher_reviews_teacher_id_status_created_at_idx" ON "teacher_reviews"("teacher_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "teacher_reviews_session_id_student_user_id_key" ON "teacher_reviews"("session_id", "student_user_id");

-- AddForeignKey
ALTER TABLE "teacher_profiles" ADD CONSTRAINT "teacher_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_availability" ADD CONSTRAINT "teacher_availability_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_time_off" ADD CONSTRAINT "teacher_time_off_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_offerings" ADD CONSTRAINT "teacher_offerings_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_host_user_id_fkey" FOREIGN KEY ("host_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_bookings" ADD CONSTRAINT "live_bookings_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "live_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_bookings" ADD CONSTRAINT "live_bookings_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_bookings" ADD CONSTRAINT "live_bookings_offering_id_fkey" FOREIGN KEY ("offering_id") REFERENCES "teacher_offerings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_bookings" ADD CONSTRAINT "live_bookings_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_attendance" ADD CONSTRAINT "live_attendance_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "live_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_attendance" ADD CONSTRAINT "live_attendance_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_reviews" ADD CONSTRAINT "teacher_reviews_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_reviews" ADD CONSTRAINT "teacher_reviews_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "live_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_reviews" ADD CONSTRAINT "teacher_reviews_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Data rules the ORM can't express.
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_time_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_capacity_check" CHECK ("capacity" >= 1 AND "price_in_paise" >= 0);
ALTER TABLE "teacher_offerings" ADD CONSTRAINT "teacher_offerings_values_check" CHECK ("duration_minutes" BETWEEN 15 AND 240 AND "price_in_paise" >= 0);
ALTER TABLE "teacher_availability" ADD CONSTRAINT "teacher_availability_range_check" CHECK ("weekday" BETWEEN 0 AND 6 AND "start_minute" >= 0 AND "end_minute" <= 1440 AND "start_minute" < "end_minute");
ALTER TABLE "teacher_reviews" ADD CONSTRAINT "teacher_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5);

-- No double booking: a host can't have two scheduled sessions that overlap.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_no_host_overlap"
  EXCLUDE USING gist ("host_user_id" WITH =, tsrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("status" = 'SCHEDULED');
