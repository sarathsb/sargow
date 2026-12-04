-- CreateEnum
CREATE TYPE "RevisionCardKind" AS ENUM ('FLASH', 'ANSWER', 'VIVA');

-- CreateTable
CREATE TABLE "revision_cards" (
    "id" UUID NOT NULL,
    "topic_id" UUID NOT NULL,
    "kind" "RevisionCardKind" NOT NULL,
    "front" JSONB NOT NULL,
    "back" JSONB NOT NULL,
    "marks" INTEGER,
    "image_url" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "revision_cards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "revision_cards_topic_id_kind_status_idx" ON "revision_cards"("topic_id", "kind", "status");

-- AddForeignKey
ALTER TABLE "revision_cards" ADD CONSTRAINT "revision_cards_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

