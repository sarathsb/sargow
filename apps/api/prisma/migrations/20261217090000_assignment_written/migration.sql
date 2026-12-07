-- AlterTable
ALTER TABLE "assignment_submissions" ADD COLUMN     "points_hit" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "assignments" ADD COLUMN     "question_id" UUID;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

