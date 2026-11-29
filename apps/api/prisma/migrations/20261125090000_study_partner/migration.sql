-- CreateEnum
CREATE TYPE "PartnerKind" AS ENUM ('PENCHO', 'DEEPU', 'VEZHU', 'KIRAN');

-- AlterTable
ALTER TABLE "user_streaks" ADD COLUMN     "shields" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "study_partners" (
    "user_id" UUID NOT NULL,
    "kind" "PartnerKind" NOT NULL,
    "nickname" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_partners_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "study_partners" ADD CONSTRAINT "study_partners_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

