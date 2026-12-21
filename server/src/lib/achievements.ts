import {
  ACHIEVEMENTS,
  ACHIEVEMENTS_BY_ID,
  TIER_NAMES,
  tierRewardPoints,
  tierScore,
  tiersReached,
  type Achievement,
} from "../../../shared/achievements";
import { ROTATION_LAYOUT } from "../../../shared/challenge-rules";
import { getPlaylistCsr, getServiceRecord } from "./halo-api";
import { getServiceHaloAccount } from "./halo-service-account";
import { notify } from "./notifications";
import { getPlayerRanks, RANKED_ARENA_PLAYLIST } from "./player-ranks";
import prisma from "./prisma";

// Achievements: measure each player's numbers, record newly reached tiers,
// and tell them. The catalog (names, thresholds) is in shared/achievements.ts.

type Metrics = Record<string, number>;

const HALO_STATS_MAX_AGE_MS = 24 * 60 * 60 * 1000; // Halo totals: refresh about daily
// The most recently added Halo metric. Saved totals without it are refetched,
// so new Halo achievements show progress right away. Update when adding one.
const NEWEST_HALO_METRIC = "halo.infectedKilled";
const isRealXuid = (xuid: string) => /^\d+$/.test(xuid);

// ---------------------------------------------------------------------------
// Halo numbers: one service record request + one rank request per refresh.

// "P111DT17H51M53.14S" (ISO 8601 duration) -> hours.
function durationHours(iso: string) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(iso);
  if (!m) return 0;
  const [, d = "0", h = "0", min = "0", s = "0"] = m;
  return Number(d) * 24 + Number(h) + Number(min) / 60 + Number(s) / 3600;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

// The parts of a service record the profile shows. Everything is a number
// except timePlayed; mode groups and medals keep Halo's own field names.
export type CareerRecord = {
  wins: number;
  losses: number;
  ties: number;
  matches: number;
  timePlayed: string;
  core: Record<string, number>;
  modes: Record<string, Record<string, number | string>>;
  medals: { nameId: number; count: number }[];
};

const MODE_GROUPS = [
  "CaptureTheFlagStats",
  "ZonesStats",
  "OddballStats",
  "StockpileStats",
  "EliminationStats",
  "ExtractionStats",
  "InfectionStats",
] as const;

function trimRecord(record: Awaited<ReturnType<typeof getServiceRecord>>): CareerRecord {
  const raw = record as unknown as Record<string, Record<string, unknown> | undefined>;
  const core: Record<string, number> = {};
  for (const [k, v] of Object.entries(record.CoreStats)) if (typeof v === "number") core[k] = v;
  const modes: CareerRecord["modes"] = {};
  for (const group of MODE_GROUPS) {
    const g = raw[group];
    if (!g) continue;
    modes[group] = Object.fromEntries(
      Object.entries(g).filter((e): e is [string, number | string] => typeof e[1] === "number" || typeof e[1] === "string"),
    );
  }
  return {
    wins: record.Wins,
    losses: record.Losses,
    ties: record.Ties,
    matches: record.MatchesCompleted,
    timePlayed: record.TimePlayed,
    core,
    modes,
    medals: (record.CoreStats.Medals ?? []).map((m) => ({ nameId: m.NameId, count: m.Count })),
  };
}

async function fetchHaloMetrics(user: { id: string; xuid: string }): Promise<{ metrics: Metrics; record: CareerRecord }> {
  const account = await getServiceHaloAccount();
  const [record, csrs, ranks] = await Promise.all([
    getServiceRecord(account, user.xuid),
    getPlaylistCsr(account, RANKED_ARENA_PLAYLIST, [user.xuid]),
    getPlayerRanks([user.id]),
  ]);
  const core = record.CoreStats;
  const modes = record as unknown as Record<string, Record<string, unknown> | undefined>;
  const best = (csrs[0]?.Result as { AllTimeMax?: { Value: number; Tier: string } } | undefined)?.AllTimeMax;
  const tierIndex = best && best.Value >= 0 ? TIER_NAMES.indexOf(best.Tier as (typeof TIER_NAMES)[number]) + 1 : 0;

  const metrics: Metrics = {
    "halo.kills": num(core.Kills),
    "halo.headshots": num(core.HeadshotKills),
    "halo.assists": num(core.Assists),
    "halo.wins": num(record.Wins),
    "halo.matches": num(record.MatchesCompleted),
    "halo.hours": Math.floor(durationHours(record.TimePlayed ?? "")),
    "halo.melee": num(core.MeleeKills),
    "halo.grenades": num(core.GrenadeKills),
    "halo.powerWeapons": num(core.PowerWeaponKills),
    "halo.damage": num(core.DamageDealt),
    "halo.callouts": num(core.CalloutAssists),
    "halo.bestSpree": num(core.MaxKillingSpree),
    "halo.flagCaptures": num(modes.CaptureTheFlagStats?.FlagCaptures),
    "halo.zoneCaptures": num(modes.ZonesStats?.ZoneCaptures),
    "halo.vehicleDestroys": num(core.VehicleDestroys),
    "halo.hijacks": num(core.Hijacks),
    "halo.personalScore": num(core.PersonalScore),
    "halo.shotsHit": num(core.ShotsHit),
    "halo.flagCarriersKilled": num(modes.CaptureTheFlagStats?.FlagCarriersKilled),
    "halo.skullHours": Math.floor(durationHours(String(modes.OddballStats?.TimeAsSkullCarrier ?? ""))),
    "halo.extractions": num(modes.ExtractionStats?.SuccessfulExtractions),
    "halo.eliminations": num(modes.EliminationStats?.Eliminations),
    "halo.seedsDeposited": num(modes.StockpileStats?.PowerSeedsDeposited),
    "halo.infectedKilled": num(modes.InfectionStats?.InfectedKilled),
    "halo.csrTier": Math.max(0, tierIndex),
    "halo.csrMax": best && best.Value >= 0 ? best.Value : 0,
    "halo.careerRank": ranks.get(user.id)?.career?.rank ?? 0,
  };
  for (const m of core.Medals ?? []) metrics[`halo.medal.${m.NameId}`] = m.Count;
  return { metrics, record: trimRecord(record) };
}

// Fetch and save a player's Halo numbers if they're missing or a day old.
// Returns the saved numbers (possibly older ones if Halo didn't answer).
async function haloMetricsFor(user: { id: string; xuid: string }, force = false) {
  const saved = await prisma.haloCareerStats.findUnique({ where: { userId: user.id } });
  // Fresh = fetched within a day, and saved since we started keeping the record.
  // Saved before a metric was added? Then it's stale too (NEWEST_HALO_METRIC).
  const fresh =
    saved?.record &&
    (saved.stats as Metrics)[NEWEST_HALO_METRIC] !== undefined &&
    Date.now() - saved.fetchedAt.getTime() < HALO_STATS_MAX_AGE_MS;
  const keep = (error: string | null) => ({
    metrics: (saved?.stats as Metrics) ?? null,
    record: (saved?.record as CareerRecord | null) ?? null,
    fetchedAt: saved?.fetchedAt ?? null,
    error,
  });
  if (!isRealXuid(user.xuid) || (fresh && !force)) return keep(null);
  try {
    const { metrics, record } = await fetchHaloMetrics(user);
    const row = await prisma.haloCareerStats.upsert({
      where: { userId: user.id },
      create: { userId: user.id, stats: metrics, record, fetchedAt: new Date() },
      update: { stats: metrics, record, fetchedAt: new Date() },
    });
    return { metrics, record, fetchedAt: row.fetchedAt, error: null };
  } catch (error) {
    // Halo busy (429) or their history is private: keep what we had.
    console.error("Halo career stats refresh failed:", error);
    return keep("Couldn't reach Halo for the latest career totals. Showing the last saved ones.");
  }
}

// ---------------------------------------------------------------------------
// Our own numbers: dailies, points, 1v1s, friends.

async function appMetrics(userId: string): Promise<Metrics> {
  const involving = { OR: [{ challengerId: userId }, { opponentId: userId }] };
  const [earned, claims, perfect, finished, friends, sent, accepted] = await Promise.all([
    prisma.pointsEntry.aggregate({ where: { userId, reason: "challenge_claim" }, _sum: { amount: true } }),
    prisma.rotatingChallengeClaim.findMany({
      where: { userId },
      select: { challenge: { select: { period: true, periodStart: true } } },
    }),
    // Periods where every challenge in the set was claimed.
    prisma.$queryRaw<{ period: string; count: bigint }[]>`
      SELECT period::text, COUNT(*) AS count FROM (
        SELECT rc.period, rc.period_start
        FROM rotating_challenge_claims c JOIN rotating_challenges rc ON rc.id = c.challenge_id
        WHERE c.user_id = ${userId}::uuid
        GROUP BY rc.period, rc.period_start
        HAVING COUNT(*) >= CASE rc.period WHEN 'daily' THEN ${ROTATION_LAYOUT.daily.length} ELSE ${ROTATION_LAYOUT.weekly.length} END
      ) full_sets GROUP BY period`,
    prisma.challenge.findMany({
      where: { ...involving, status: { in: ["completed", "expired"] } },
      orderBy: { completedAt: "asc" },
      select: {
        winnerId: true,
        challengerId: true,
        opponentId: true,
        betPoints: true,
        betAmount: true,
        rematchOfId: true,
        metricKind: true,
        metricKey: true,
        playlist: true,
        acceptedAt: true,
        completedAt: true,
      },
    }),
    prisma.friendship.count({ where: { status: "accepted", OR: [{ requesterId: userId }, { addresseeId: userId }] } }),
    prisma.challenge.count({ where: { challengerId: userId } }),
    prisma.challenge.count({ where: { opponentId: userId, acceptedAt: { not: null } } }),
  ]);

  const wins = finished.filter((c) => c.winnerId === userId);
  // Longest run of wins in a row (anything else ends a run).
  let bestStreak = 0;
  let run = 0;
  for (const c of finished) {
    run = c.winnerId === userId ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }
  const perfectCount = (period: string) => Number(perfect.find((p) => p.period === period)?.count ?? 0);
  const otherSide = (c: (typeof finished)[number]) => (c.challengerId === userId ? c.opponentId : c.challengerId);

  // Most 1v1s finished against one friend.
  const perRival = new Map<string, number>();
  for (const c of finished) perRival.set(otherSide(c), (perRival.get(otherSide(c)) ?? 0) + 1);

  // Longest run of back-to-back periods (days or weeks) with a claim.
  const longestRun = (period: "daily" | "weekly", stepMs: number) => {
    const starts = [
      ...new Set(claims.filter((c) => c.challenge.period === period).map((c) => c.challenge.periodStart.getTime())),
    ].sort((a, b) => a - b);
    let best = 0;
    let len = 0;
    starts.forEach((t, i) => {
      len = i > 0 && t - starts[i - 1] === stepMs ? len + 1 : 1;
      best = Math.max(best, len);
    });
    return best;
  };
  const DAY = 24 * 60 * 60 * 1000;

  return {
    "app.pointsEarned": earned._sum.amount ?? 0,
    "app.dailies": claims.filter((c) => c.challenge.period === "daily").length,
    "app.weeklies": claims.filter((c) => c.challenge.period === "weekly").length,
    "app.perfectDays": perfectCount("daily"),
    "app.perfectWeeks": perfectCount("weekly"),
    "app.wins": wins.length,
    "app.played": finished.length,
    "app.bestWinStreak": bestStreak,
    "app.rivalsBeaten": new Set(wins.map((c) => (c.challengerId === userId ? c.opponentId : c.challengerId))).size,
    "app.stakesWon": wins.filter((c) => c.betPoints).length,
    "app.biggestPot": Math.max(0, ...wins.map((c) => (c.betPoints ?? 0) * 2)),
    "app.rematchWins": wins.filter((c) => c.rematchOfId).length,
    "app.friends": friends,
    // Stakes and side bets: what you won is the loser's share.
    "app.stakePointsWon": wins.reduce((n, c) => n + (c.betPoints ?? 0), 0),
    "app.moneyWon": wins.reduce((n, c) => n + (c.betAmount ?? 0), 0),
    "app.quickWins": wins.filter(
      (c) => c.acceptedAt && c.completedAt && c.completedAt.getTime() - c.acceptedAt.getTime() <= DAY,
    ).length,
    "app.medalWins": wins.filter((c) => c.metricKind === "medal").length,
    "app.rankedWins": wins.filter((c) => c.playlist === "ranked").length,
    "app.distinctWins": new Set(wins.map((c) => `${c.metricKind}:${c.metricKey}`)).size,
    "app.topRivalGames": Math.max(0, ...perRival.values()),
    "app.challengesSent": sent,
    "app.challengesAccepted": accepted,
    "app.dailyStreak": longestRun("daily", DAY),
    "app.weeklyStreak": longestRun("weekly", 7 * DAY),
  };
}

// ---------------------------------------------------------------------------
// Recording unlocks.

// Save any newly reached tiers and notify. A per-user lock makes two checks
// at the same moment take turns, so nothing is unlocked (or announced) twice.
async function recordUnlocks(userId: string, metrics: Metrics) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"achievements:" + userId}))`;
    const have = await tx.userAchievement.findMany({ where: { userId }, select: { achievementId: true, tier: true } });
    const got = new Set(have.map((h) => `${h.achievementId}:${h.tier}`));

    const fresh: { achievementId: string; tier: number }[] = [];
    const collect = (list: Achievement[]) => {
      for (const a of list) {
        const value = metrics[a.metric];
        if (value === undefined) continue; // no data (e.g. Halo not fetched yet)
        for (let tier = 1; tier <= tiersReached(a, value); tier++) {
          if (!got.has(`${a.id}:${tier}`)) fresh.push({ achievementId: a.id, tier });
        }
      }
    };
    // Everything else first, then the milestones, which count the unlocks
    // (including the ones just reached), so they never lag a check behind.
    collect(ACHIEVEMENTS.filter((a) => a.category !== "milestones"));
    const all = [...have, ...fresh];
    metrics["app.tiersUnlocked"] = all.length;
    metrics["app.achievementScore"] = all.reduce((n, u) => n + tierScore(u.tier), 0);
    collect(ACHIEVEMENTS.filter((a) => a.category === "milestones"));
    if (fresh.length === 0) return 0;

    await tx.userAchievement.createMany({ data: fresh.map((f) => ({ userId, ...f })), skipDuplicates: true });
    // Reward points: one ledger row for this batch of unlocks.
    const reward = fresh.reduce((n, f) => n + tierRewardPoints(f.tier), 0);
    const first = fresh[0];
    await tx.pointsEntry.create({
      data: {
        userId,
        amount: reward,
        reason: "achievement",
        description:
          fresh.length === 1
            ? `Achievement: ${ACHIEVEMENTS_BY_ID.get(first.achievementId)!.name} ${TIER_NAMES[first.tier - 1]}`
            : `Achievements: ${fresh.length} tiers unlocked`,
      },
    });
    await notify(tx, unlockNotifications(userId, fresh, reward));
    return fresh.length;
  });
}

// One notification per achievement (its highest new tier), or a single
// summary when a lot unlock at once (like a veteran's first visit).
function unlockNotifications(userId: string, fresh: { achievementId: string; tier: number }[], reward: number) {
  const pts = ` +${reward.toLocaleString()} pts.`;
  const top = new Map<string, number>();
  for (const f of fresh) top.set(f.achievementId, Math.max(top.get(f.achievementId) ?? 0, f.tier));
  if (top.size > 3) {
    return [
      {
        userId,
        type: "achievement_unlocked" as const,
        title: `You unlocked ${fresh.length} achievement tiers`,
        body: `Including ${[...top.keys()].slice(0, 3).map((id) => ACHIEVEMENTS_BY_ID.get(id)!.name).join(", ")} and more.${pts}`,
      },
    ];
  }
  return [...top].map(([id, tier]) => {
    const a = ACHIEVEMENTS_BY_ID.get(id) as Achievement;
    return {
      userId,
      type: "achievement_unlocked" as const,
      title: `Achievement unlocked: ${a.name} ${TIER_NAMES[tier - 1]}`,
      body: (tier === a.tiers.length ? "That's the top tier. Legendary." : "Keep going for the next tier.") + pts,
    };
  });
}

// ---------------------------------------------------------------------------
// Public functions.

// Measure everything for one player, record unlocks, and return their
// achievements with progress. Used by the profile page.
export async function getAchievementsFor(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, xuid: true } });
  const [halo, app] = await Promise.all([haloMetricsFor(user), appMetrics(userId)]);
  const metrics: Metrics = { ...app, ...(halo.metrics ?? {}) };
  await recordUnlocks(userId, metrics);

  const unlocked = await prisma.userAchievement.findMany({ where: { userId } });
  const unlockedAt = new Map(unlocked.map((u) => [`${u.achievementId}:${u.tier}`, u.unlockedAt]));
  // Milestones count every unlock, including the ones just recorded.
  const score = unlocked.reduce((n, u) => n + tierScore(u.tier), 0);
  metrics["app.tiersUnlocked"] = unlocked.length;
  metrics["app.achievementScore"] = score;
  return {
    achievements: ACHIEVEMENTS.map((a) => ({
      id: a.id,
      // null = no data yet (Halo totals not fetched); medals never earned are 0.
      value: metrics[a.metric] ?? (a.metric.startsWith("halo.medal.") && halo.metrics ? 0 : null),
      tiers: a.tiers.map((_, i) => unlockedAt.get(`${a.id}:${i + 1}`) ?? null),
    })),
    score,
    haloUpdatedAt: halo.fetchedAt,
    haloError: halo.error,
  };
}

export const SHOWCASE_SIZE = 3;

// The achievements a player pinned, each at its highest unlocked tier.
// Pins without an unlocked tier (or no longer in the catalog) are skipped.
export async function getShowcase(userId: string, ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await prisma.userAchievement.findMany({
    where: { userId, achievementId: { in: ids } },
    orderBy: { tier: "desc" },
  });
  return ids.flatMap((id) => {
    const top = rows.find((r) => r.achievementId === id);
    return top && ACHIEVEMENTS_BY_ID.has(id) ? [{ id, tier: top.tier, unlockedAt: top.unlockedAt }] : [];
  });
}

// Pin achievements (replaces the list). Only ones you've unlocked count.
export async function setShowcase(userId: string, ids: string[]) {
  const unique = [...new Set(ids)].slice(0, SHOWCASE_SIZE);
  const unlocked = await prisma.userAchievement.findMany({
    where: { userId, achievementId: { in: unique } },
    distinct: ["achievementId"],
    select: { achievementId: true },
  });
  const ok = new Set(unlocked.map((u) => u.achievementId));
  const showcase = unique.filter((id) => ok.has(id));
  await prisma.user.update({ where: { id: userId }, data: { showcase } });
  return showcase;
}

// A player's achievement score (the sum of their unlocked tiers' scores).
export async function getAchievementScore(userId: string) {
  const byTier = await prisma.userAchievement.groupBy({ by: ["tier"], where: { userId }, _count: true });
  return byTier.reduce((n, t) => n + tierScore(t.tier) * t._count, 0);
}

// A player's career stats for the profile (refreshed if a day old).
export async function getCareerStatsFor(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, xuid: true } });
  const { record, fetchedAt, error } = await haloMetricsFor(user);
  return { record, fetchedAt, error };
}

// Re-check one player after something happened (a claim, a result, a new
// friend). Uses saved Halo numbers; never makes the caller wait or fail.
export function checkAchievementsInBackground(...userIds: string[]) {
  for (const userId of userIds) {
    (async () => {
      const saved = await prisma.haloCareerStats.findUnique({ where: { userId } });
      await recordUnlocks(userId, { ...(await appMetrics(userId)), ...((saved?.stats as Metrics) ?? {}) });
    })().catch((error) => console.error("Achievement check failed:", error));
  }
}

// For the hourly job: refresh Halo numbers older than a day, one player at a
// time (gentle on Halo's rate limits), and record any unlocks.
export async function refreshStaleCareerStats(limit = 25) {
  const cutoff = new Date(Date.now() - HALO_STATS_MAX_AGE_MS);
  const users = await prisma.user.findMany({
    where: { OR: [{ haloCareerStats: null }, { haloCareerStats: { fetchedAt: { lt: cutoff } } }] },
    select: { id: true, xuid: true },
    take: limit * 2,
  });
  let refreshed = 0;
  for (const user of users.filter((u) => isRealXuid(u.xuid)).slice(0, limit)) {
    const halo = await haloMetricsFor(user);
    if (!halo.error) refreshed++;
    await recordUnlocks(user.id, { ...(await appMetrics(user.id)), ...(halo.metrics ?? {}) });
    await new Promise((r) => setTimeout(r, 1000));
  }
  return refreshed;
}

export type AchievementsResult = Awaited<ReturnType<typeof getAchievementsFor>>;
