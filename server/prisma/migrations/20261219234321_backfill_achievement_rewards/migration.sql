-- Achievement tiers now pay reward points. Pay players once for the tiers
-- they had already unlocked before this change (Bronze 5 ... Onyx 100, as in
-- shared/achievements.ts TIER_REWARD_POINTS).
INSERT INTO "points_entries" ("id", "user_id", "amount", "reason", "description", "created_at")
SELECT gen_random_uuid(), "user_id",
       SUM(CASE "tier" WHEN 1 THEN 5 WHEN 2 THEN 10 WHEN 3 THEN 20 WHEN 4 THEN 40 WHEN 5 THEN 60 ELSE 100 END),
       'achievement',
       'Achievement rewards: ' || COUNT(*) || ' tiers unlocked earlier',
       NOW()
FROM "user_achievements"
GROUP BY "user_id";
