-- CreateEnum
CREATE TYPE "friendship_status" AS ENUM ('pending', 'accepted');

-- CreateEnum
CREATE TYPE "challenge_format" AS ENUM ('first_to', 'single_match', 'most_over_matches', 'head_to_head');

-- CreateEnum
CREATE TYPE "metric_kind" AS ENUM ('stat', 'medal');

-- CreateEnum
CREATE TYPE "playlist_filter" AS ENUM ('any', 'ranked', 'social');

-- CreateEnum
CREATE TYPE "challenge_status" AS ENUM ('pending', 'active', 'completed', 'expired', 'declined', 'cancelled');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "xuid" TEXT NOT NULL,
    "gamertag" TEXT NOT NULL,
    "gamerpic_url" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friendships" (
    "id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "addressee_id" UUID NOT NULL,
    "status" "friendship_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepted_at" TIMESTAMPTZ,

    CONSTRAINT "friendships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_tokens" (
    "name" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_tokens_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "medals" (
    "name_id" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "sprite_index" INTEGER NOT NULL,
    "sorting_weight" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "medals_pkey" PRIMARY KEY ("name_id")
);

-- CreateTable
CREATE TABLE "career_ranks" (
    "rank" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "tier_type" TEXT NOT NULL,
    "xp_required" INTEGER NOT NULL,
    "icon_path" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "career_ranks_pkey" PRIMARY KEY ("rank")
);

-- CreateTable
CREATE TABLE "player_ranks" (
    "user_id" UUID NOT NULL,
    "career_rank" INTEGER,
    "career_xp" INTEGER,
    "csr_value" INTEGER,
    "csr_tier" TEXT,
    "csr_sub_tier" INTEGER,
    "csr_placement_left" INTEGER,
    "fetched_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "player_ranks_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "challenges" (
    "id" UUID NOT NULL,
    "challenger_id" UUID NOT NULL,
    "opponent_id" UUID NOT NULL,
    "format" "challenge_format" NOT NULL,
    "metric_kind" "metric_kind",
    "metric_key" TEXT,
    "target" INTEGER,
    "match_count" INTEGER,
    "playlist" "playlist_filter" NOT NULL DEFAULT 'any',
    "duration_days" INTEGER NOT NULL,
    "status" "challenge_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepted_at" TIMESTAMPTZ,
    "deadline" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "winner_id" UUID,
    "forfeited_by_id" UUID,

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_results" (
    "match_id" TEXT NOT NULL,
    "xuid" TEXT NOT NULL,
    "start_time" TIMESTAMPTZ NOT NULL,
    "end_time" TIMESTAMPTZ NOT NULL,
    "playlist_id" TEXT,
    "ranked" BOOLEAN NOT NULL,
    "team_id" INTEGER NOT NULL,
    "outcome" INTEGER NOT NULL,
    "stats" JSONB NOT NULL,
    "medals" JSONB NOT NULL,

    CONSTRAINT "match_results_pkey" PRIMARY KEY ("match_id","xuid")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_xuid_key" ON "users"("xuid");

-- CreateIndex
CREATE INDEX "match_results_player_time" ON "match_results"("xuid", "start_time");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_addressee_id_fkey" FOREIGN KEY ("addressee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_ranks" ADD CONSTRAINT "player_ranks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_challenger_id_fkey" FOREIGN KEY ("challenger_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_opponent_id_fkey" FOREIGN KEY ("opponent_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_winner_id_fkey" FOREIGN KEY ("winner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_forfeited_by_id_fkey" FOREIGN KEY ("forfeited_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Rules Prisma's schema language can't express, written by hand.

-- A->B and B->A are the same friendship: indexing the pair in sorted order
-- (smaller id first) makes the database reject a second row for the pair.
CREATE UNIQUE INDEX "friendships_pair_unique" ON "friendships" (LEAST("requester_id", "addressee_id"), GREATEST("requester_id", "addressee_id"));

-- Nobody can friend or challenge themselves.
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_not_self" CHECK ("requester_id" <> "addressee_id");
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_not_self" CHECK ("challenger_id" <> "opponent_id");

-- Each format needs certain fields (see shared/challenge-rules.ts).
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_terms_valid" CHECK (CASE "format"
  WHEN 'head_to_head' THEN "metric_kind" IS NULL AND "target" > 0
  WHEN 'most_over_matches' THEN "metric_kind" IS NOT NULL AND "match_count" > 0
  ELSE "metric_kind" IS NOT NULL AND "target" > 0
END);
