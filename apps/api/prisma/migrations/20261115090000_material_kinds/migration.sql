-- CreateEnum
CREATE TYPE "MaterialKind" AS ENUM ('NOTE', 'PDF', 'TOPIC_REVIEW', 'IMAGE', 'VIDEO', 'INTERACTIVE', 'CONCEPT_MAP');
-- AlterTable
ALTER TABLE "study_materials" ADD COLUMN     "concept_map" JSONB,
ADD COLUMN     "duration_sec" INTEGER,
ADD COLUMN     "interactive_url" TEXT,
ADD COLUMN     "kind" "MaterialKind" NOT NULL DEFAULT 'PDF';
-- CreateIndex
CREATE INDEX "study_materials_topic_id_kind_idx" ON "study_materials"("topic_id", "kind");

-- Backfill kind from the legacy free-text material_type
UPDATE "study_materials" SET "kind" = CASE
  WHEN upper("material_type") LIKE 'NOTE%' OR upper("material_type") = 'TEXT' THEN 'NOTE'::"MaterialKind"
  WHEN upper("material_type") IN ('VIDEO','IMAGE','TOPIC_REVIEW','INTERACTIVE','CONCEPT_MAP') THEN upper("material_type")::"MaterialKind"
  ELSE 'PDF'::"MaterialKind"
END;
