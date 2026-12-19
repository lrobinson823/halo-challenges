-- CreateEnum
CREATE TYPE "rotation_period" AS ENUM ('daily', 'weekly');

-- CreateEnum
CREATE TYPE "points_reason" AS ENUM ('challenge_claim', 'bet_hold', 'bet_payout', 'bet_refund');

-- CreateTable
CREATE TABLE "rotating_challenges" (
    "id" UUID NOT NULL,
    "period" "rotation_period" NOT NULL,
    "period_start" TIMESTAMPTZ NOT NULL,
    "period_end" TIMESTAMPTZ NOT NULL,
    "slot" INTEGER NOT NULL,
    "template" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "metric_key" TEXT,
    "target" INTEGER NOT NULL,
    "ranked_only" BOOLEAN NOT NULL DEFAULT false,
    "difficulty" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rotating_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rotating_challenge_claims" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "challenge_id" UUID NOT NULL,
    "claimed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rotating_challenge_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "points_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" "points_reason" NOT NULL,
    "description" TEXT NOT NULL,
    "claim_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "points_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rotating_challenges_period_period_start_slot_key" ON "rotating_challenges"("period", "period_start", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "rotating_challenge_claims_user_id_challenge_id_key" ON "rotating_challenge_claims"("user_id", "challenge_id");

-- CreateIndex
CREATE UNIQUE INDEX "points_entries_claim_id_key" ON "points_entries"("claim_id");

-- CreateIndex
CREATE INDEX "points_entries_user_id_created_at_idx" ON "points_entries"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "rotating_challenge_claims" ADD CONSTRAINT "rotating_challenge_claims_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rotating_challenge_claims" ADD CONSTRAINT "rotating_challenge_claims_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "rotating_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points_entries" ADD CONSTRAINT "points_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points_entries" ADD CONSTRAINT "points_entries_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "rotating_challenge_claims"("id") ON DELETE SET NULL ON UPDATE CASCADE;
