-- CreateTable
CREATE TABLE "gk_facts" (
    "id" UUID NOT NULL,
    "text" JSONB NOT NULL,
    "category" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "gk_facts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "gk_facts_status_deleted_at_idx" ON "gk_facts"("status", "deleted_at");

