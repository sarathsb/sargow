-- Phase 2: coupon ledger, attempt limits, late assignment policy

ALTER TABLE "quizzes" ADD COLUMN IF NOT EXISTS "max_attempts" INTEGER;
ALTER TABLE "mock_tests" ADD COLUMN IF NOT EXISTS "max_attempts" INTEGER;

ALTER TABLE "assignments"
  ADD COLUMN IF NOT EXISTS "allow_late_submissions" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "coupons"
  ADD COLUMN IF NOT EXISTS "max_uses_per_user" INTEGER,
  ADD COLUMN IF NOT EXISTS "min_amount_in_paise" INTEGER,
  ADD COLUMN IF NOT EXISTS "plan_code" TEXT;

CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
  "id" UUID NOT NULL,
  "coupon_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "payment_id" UUID,
  "discount_in_paise" INTEGER NOT NULL,
  "redeemed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "coupon_redemptions_payment_id_key"
  ON "coupon_redemptions"("payment_id");

CREATE INDEX IF NOT EXISTS "coupon_redemptions_coupon_id_user_id_idx"
  ON "coupon_redemptions"("coupon_id", "user_id");

CREATE INDEX IF NOT EXISTS "coupon_redemptions_user_id_redeemed_at_idx"
  ON "coupon_redemptions"("user_id", "redeemed_at");

DO $$ BEGIN
  ALTER TABLE "coupon_redemptions"
    ADD CONSTRAINT "coupon_redemptions_coupon_id_fkey"
    FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "coupon_redemptions"
    ADD CONSTRAINT "coupon_redemptions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "coupon_redemptions"
    ADD CONSTRAINT "coupon_redemptions_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
