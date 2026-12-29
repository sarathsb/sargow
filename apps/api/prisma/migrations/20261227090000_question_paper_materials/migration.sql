-- AlterEnum
ALTER TYPE "MaterialKind" ADD VALUE 'QUESTION_PAPER';

-- AlterTable
ALTER TABLE "study_materials" ADD COLUMN     "paper_type" TEXT,
ADD COLUMN     "paper_year" INTEGER;

