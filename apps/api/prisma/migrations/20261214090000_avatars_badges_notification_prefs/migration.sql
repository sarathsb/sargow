-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN     "avatar" TEXT,
ADD COLUMN     "muted_push_kinds" "NotificationKind"[] DEFAULT ARRAY[]::"NotificationKind"[],
ADD COLUMN     "quiet_from_hour" INTEGER,
ADD COLUMN     "quiet_until_hour" INTEGER;

-- CreateTable
CREATE TABLE "user_badges" (
    "user_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "earned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_badges_pkey" PRIMARY KEY ("user_id","code")
);

-- AddForeignKey
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

