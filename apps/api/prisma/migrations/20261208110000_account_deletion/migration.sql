-- AlterTable
ALTER TABLE "users" ADD COLUMN     "anonymised_at" TIMESTAMP(3),
ADD COLUMN     "deletion_requested_at" TIMESTAMP(3);

