-- CreateEnum
CREATE TYPE "PromiseTrigger" AS ENUM ('AFTER_SCHOOL', 'AFTER_TUITION', 'AFTER_TEA', 'BEFORE_DINNER');

-- CreateTable
CREATE TABLE "study_promises" (
    "user_id" UUID NOT NULL,
    "trigger" "PromiseTrigger" NOT NULL,
    "minutes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_promises_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "diary_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "learned" TEXT,
    "hard" TEXT,
    "good" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "diary_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "diary_entries_user_id_date_key" ON "diary_entries"("user_id", "date");

-- AddForeignKey
ALTER TABLE "study_promises" ADD CONSTRAINT "study_promises_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diary_entries" ADD CONSTRAINT "diary_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

