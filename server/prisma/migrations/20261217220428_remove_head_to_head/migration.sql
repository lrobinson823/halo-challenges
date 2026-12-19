-- Remove the head-to-head format and the custom-game flag it used.
-- One transaction: all of it applies, or none of it.
BEGIN;

-- The hand-written rule from the init migration names 'head_to_head', so it
-- has to go before the enum can change. Re-added below without it.
ALTER TABLE "challenges" DROP CONSTRAINT "challenges_terms_valid";

-- Postgres can't delete one value from an enum: build the new type, move the
-- column onto it, then swap the names.
CREATE TYPE "challenge_format_new" AS ENUM ('first_to', 'single_match', 'most_over_matches');
ALTER TABLE "challenges" ALTER COLUMN "format" TYPE "challenge_format_new" USING ("format"::text::"challenge_format_new");
ALTER TYPE "challenge_format" RENAME TO "challenge_format_old";
ALTER TYPE "challenge_format_new" RENAME TO "challenge_format";
DROP TYPE "public"."challenge_format_old";

-- Every format measures a stat or a medal now.
ALTER TABLE "challenges" ALTER COLUMN "metric_kind" SET NOT NULL,
ALTER COLUMN "metric_key" SET NOT NULL;

-- Each format needs certain fields (see shared/challenge-rules.ts).
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_terms_valid" CHECK (CASE "format"
  WHEN 'most_over_matches' THEN "match_count" > 0
  ELSE "target" > 0
END);

-- Custom games were only saved for head-to-head.
ALTER TABLE "match_results" DROP COLUMN "custom";

COMMIT;
