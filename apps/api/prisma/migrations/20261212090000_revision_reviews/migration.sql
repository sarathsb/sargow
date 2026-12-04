-- CreateTable
CREATE TABLE "revision_reviews" (
    "user_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "stage" INTEGER NOT NULL DEFAULT 0,
    "due_on" DATE NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "revision_reviews_pkey" PRIMARY KEY ("user_id","card_id")
);

-- CreateIndex
CREATE INDEX "revision_reviews_user_id_due_on_idx" ON "revision_reviews"("user_id", "due_on");

-- CreateIndex
CREATE INDEX "revision_reviews_due_on_idx" ON "revision_reviews"("due_on");

-- AddForeignKey
ALTER TABLE "revision_reviews" ADD CONSTRAINT "revision_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision_reviews" ADD CONSTRAINT "revision_reviews_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "revision_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

