-- AlterTable
ALTER TABLE "planner_items" ADD COLUMN     "revision" BOOLEAN NOT NULL DEFAULT false;


-- Items made before this column existed: revision ones are titled "Revise: ..."
UPDATE "planner_items" SET "revision" = true WHERE "plan_id" IS NOT NULL AND "title" LIKE 'Revise: %';
