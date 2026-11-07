-- Phase 6: Institute fees + payment extensions (incremental)

CREATE TYPE "PaymentPurpose" AS ENUM ('SUBSCRIPTION', 'INSTITUTE_FEE');
CREATE TYPE "FeeAssignmentStatus" AS ENUM ('PENDING', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED');
CREATE TYPE "FeeInstallmentStatus" AS ENUM ('PENDING', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED', 'WAIVED');
CREATE TYPE "FeeDiscountType" AS ENUM ('FIXED', 'PERCENT');
CREATE TYPE "FeeRefundStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');

ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "purpose" "PaymentPurpose" NOT NULL DEFAULT 'SUBSCRIPTION';
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "student_profile_id" UUID;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "fee_installment_id" UUID;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "method" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "reference_number" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "remarks" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "recorded_by_user_id" UUID;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "idempotency_key" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "payments_idempotency_key_key" ON "payments"("idempotency_key");
CREATE INDEX IF NOT EXISTS "payments_organization_id_status_idx" ON "payments"("organization_id", "status");
CREATE INDEX IF NOT EXISTS "payments_fee_installment_id_idx" ON "payments"("fee_installment_id");

ALTER TABLE "payment_transactions" ADD COLUMN IF NOT EXISTS "provider_event_id" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "payment_transactions_provider_event_id_key" ON "payment_transactions"("provider_event_id");

CREATE TABLE "fee_plans" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "academic_year_id" UUID,
    "course_id" UUID,
    "batch_id" UUID,
    "total_amount_in_paise" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "installment_count" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "fee_plans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fee_plans_organization_id_code_key" ON "fee_plans"("organization_id", "code");
CREATE INDEX "fee_plans_organization_id_is_active_idx" ON "fee_plans"("organization_id", "is_active");

CREATE TABLE "fee_assignments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "fee_plan_id" UUID NOT NULL,
    "student_profile_id" UUID NOT NULL,
    "status" "FeeAssignmentStatus" NOT NULL DEFAULT 'PENDING',
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "gross_amount_in_paise" INTEGER NOT NULL,
    "discount_amount_in_paise" INTEGER NOT NULL DEFAULT 0,
    "net_amount_in_paise" INTEGER NOT NULL,
    "paid_amount_in_paise" INTEGER NOT NULL DEFAULT 0,
    "assigned_by_user_id" UUID,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "fee_assignments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fee_assignments_organization_id_fee_plan_id_student_profile_id_key" ON "fee_assignments"("organization_id", "fee_plan_id", "student_profile_id");
CREATE INDEX "fee_assignments_organization_id_status_idx" ON "fee_assignments"("organization_id", "status");
CREATE INDEX "fee_assignments_organization_id_student_profile_id_idx" ON "fee_assignments"("organization_id", "student_profile_id");

CREATE TABLE "fee_installments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "fee_assignment_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "label" TEXT,
    "due_date" DATE NOT NULL,
    "amount_in_paise" INTEGER NOT NULL,
    "paid_amount_in_paise" INTEGER NOT NULL DEFAULT 0,
    "status" "FeeInstallmentStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "fee_installments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fee_installments_fee_assignment_id_sequence_key" ON "fee_installments"("fee_assignment_id", "sequence");
CREATE INDEX "fee_installments_organization_id_status_due_date_idx" ON "fee_installments"("organization_id", "status", "due_date");

CREATE TABLE "fee_discounts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "fee_assignment_id" UUID NOT NULL,
    "type" "FeeDiscountType" NOT NULL,
    "value" INTEGER NOT NULL,
    "amount_in_paise" INTEGER NOT NULL,
    "reason" TEXT,
    "applied_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_discounts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fee_discounts_organization_id_fee_assignment_id_idx" ON "fee_discounts"("organization_id", "fee_assignment_id");

CREATE TABLE "fee_receipts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "fee_installment_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "amount_in_paise" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "method" TEXT,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issued_by_user_id" UUID,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fee_receipts_organization_id_receipt_number_key" ON "fee_receipts"("organization_id", "receipt_number");
CREATE INDEX "fee_receipts_organization_id_issued_at_idx" ON "fee_receipts"("organization_id", "issued_at");

CREATE TABLE "fee_refunds" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "amount_in_paise" INTEGER NOT NULL,
    "reason" TEXT,
    "status" "FeeRefundStatus" NOT NULL DEFAULT 'PENDING',
    "provider_refund_id" TEXT,
    "created_by_user_id" UUID,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "fee_refunds_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fee_refunds_organization_id_status_idx" ON "fee_refunds"("organization_id", "status");
CREATE INDEX "fee_refunds_payment_id_idx" ON "fee_refunds"("payment_id");

ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "fee_assignments" ADD CONSTRAINT "fee_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_assignments" ADD CONSTRAINT "fee_assignments_fee_plan_id_fkey" FOREIGN KEY ("fee_plan_id") REFERENCES "fee_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fee_assignments" ADD CONSTRAINT "fee_assignments_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_assignments" ADD CONSTRAINT "fee_assignments_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "fee_installments" ADD CONSTRAINT "fee_installments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_installments" ADD CONSTRAINT "fee_installments_fee_assignment_id_fkey" FOREIGN KEY ("fee_assignment_id") REFERENCES "fee_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fee_discounts" ADD CONSTRAINT "fee_discounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_discounts" ADD CONSTRAINT "fee_discounts_fee_assignment_id_fkey" FOREIGN KEY ("fee_assignment_id") REFERENCES "fee_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_discounts" ADD CONSTRAINT "fee_discounts_applied_by_user_id_fkey" FOREIGN KEY ("applied_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_fee_installment_id_fkey" FOREIGN KEY ("fee_installment_id") REFERENCES "fee_installments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_issued_by_user_id_fkey" FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "fee_refunds" ADD CONSTRAINT "fee_refunds_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_refunds" ADD CONSTRAINT "fee_refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fee_refunds" ADD CONSTRAINT "fee_refunds_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_fee_installment_id_fkey" FOREIGN KEY ("fee_installment_id") REFERENCES "fee_installments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
