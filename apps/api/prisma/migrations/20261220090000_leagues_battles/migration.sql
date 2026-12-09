-- CreateEnum
CREATE TYPE "LeagueTier" AS ENUM ('BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND');

-- CreateEnum
CREATE TYPE "LeagueOutcome" AS ENUM ('PROMOTED', 'STAYED', 'DEMOTED');

-- CreateTable
CREATE TABLE "user_leagues" (
    "user_id" UUID NOT NULL,
    "tier" "LeagueTier" NOT NULL DEFAULT 'BRONZE',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_leagues_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "league_entries" (
    "id" UUID NOT NULL,
    "week_start" DATE NOT NULL,
    "tier" "LeagueTier" NOT NULL,
    "group_no" INTEGER NOT NULL,
    "user_id" UUID NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "outcome" "LeagueOutcome",
    "settled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "league_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "battles" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "quiz_id" UUID NOT NULL,
    "challenger_id" UUID NOT NULL,
    "opponent_id" UUID,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "xp_awarded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "battles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "league_entries_week_start_tier_group_no_xp_idx" ON "league_entries"("week_start", "tier", "group_no", "xp");

-- CreateIndex
CREATE INDEX "league_entries_settled_at_week_start_idx" ON "league_entries"("settled_at", "week_start");

-- CreateIndex
CREATE UNIQUE INDEX "league_entries_week_start_user_id_key" ON "league_entries"("week_start", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "battles_code_key" ON "battles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "battles_quiz_id_key" ON "battles"("quiz_id");

-- CreateIndex
CREATE INDEX "battles_challenger_id_created_at_idx" ON "battles"("challenger_id", "created_at");

-- CreateIndex
CREATE INDEX "battles_opponent_id_created_at_idx" ON "battles"("opponent_id", "created_at");

-- AddForeignKey
ALTER TABLE "user_leagues" ADD CONSTRAINT "user_leagues_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_entries" ADD CONSTRAINT "league_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "battles" ADD CONSTRAINT "battles_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "battles" ADD CONSTRAINT "battles_challenger_id_fkey" FOREIGN KEY ("challenger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "battles" ADD CONSTRAINT "battles_opponent_id_fkey" FOREIGN KEY ("opponent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

