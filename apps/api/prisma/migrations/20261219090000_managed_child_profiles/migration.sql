-- AlterEnum
ALTER TYPE "FamilyLinkSource" ADD VALUE 'MANAGED';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "managed_by_user_id" UUID,
ADD COLUMN     "profile_pin_failed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "profile_pin_hash" TEXT,
ADD COLUMN     "profile_pin_locked_until" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "users_managed_by_user_id_idx" ON "users"("managed_by_user_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_managed_by_user_id_fkey" FOREIGN KEY ("managed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

