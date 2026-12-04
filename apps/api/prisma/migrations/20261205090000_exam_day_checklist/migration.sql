-- CreateTable
CREATE TABLE "exam_day_checklists" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "sections" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_day_checklists_pkey" PRIMARY KEY ("id")
);

