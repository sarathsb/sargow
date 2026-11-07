-- CreateEnum
CREATE TYPE "PlannerItemStatus" AS ENUM ('PENDING', 'DONE');

-- CreateTable
CREATE TABLE "planner_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "status" "PlannerItemStatus" NOT NULL DEFAULT 'PENDING',
    "related_type" TEXT,
    "related_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planner_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "planner_items_user_id_scheduled_at_idx" ON "planner_items"("user_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "planner_items_user_id_status_idx" ON "planner_items"("user_id", "status");

-- AddForeignKey
ALTER TABLE "planner_items" ADD CONSTRAINT "planner_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
