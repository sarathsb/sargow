-- CreateTable
CREATE TABLE "waitlist_signups" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "role" TEXT NOT NULL,
    "interest" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "consent_version" TEXT NOT NULL,
    "consent_at" TIMESTAMP(3) NOT NULL,
    "utm_source" TEXT,
    "utm_medium" TEXT,
    "utm_campaign" TEXT,
    "utm_content" TEXT,
    "referrer_host" TEXT,
    "landing_path" TEXT,
    "signup_count" INTEGER NOT NULL DEFAULT 1,
    "contacted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waitlist_signups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "waitlist_signups_phone_key" ON "waitlist_signups"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "waitlist_signups_email_key" ON "waitlist_signups"("email");

-- CreateIndex
CREATE INDEX "waitlist_signups_created_at_idx" ON "waitlist_signups"("created_at");

-- CreateIndex
CREATE INDEX "waitlist_signups_utm_source_created_at_idx" ON "waitlist_signups"("utm_source", "created_at");

-- CreateIndex
CREATE INDEX "waitlist_signups_role_created_at_idx" ON "waitlist_signups"("role", "created_at");

