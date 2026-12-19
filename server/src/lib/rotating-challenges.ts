import {
  isStatKey,
  ROTATION_LAYOUT as LAYOUT,
  ROTATION_POINTS as POINTS,
  STATS,
  type RotationDifficulty as Difficulty,
  type StatKey,
} from "../../../shared/challenge-rules";
import type { MatchResult, RotatingChallenge, RotationPeriod } from "../generated/prisma/client";
import { getSavedMatches, syncPlayerMatches } from "./halo-matches";
import prisma from "./prisma";

// Daily & weekly challenges: our own, the same for everyone.
//
// How a set comes to exist: nobody "runs" a generator. The first time anyone
// opens the page after a reset, ensureSet() sees no rows for the new period
// and creates them. The picks come from a random generator SEEDED with the
// period's start time, so even if two requests create the set at the same
// moment, they pick the exact same challenges (and the unique index drops
// the duplicate).

// ---------------------------------------------------------------------------
// When periods start and end. Resets happen at 18:00 UTC (daily), and on
// Tuesdays at 18:00 UTC (weekly): the same moments as Halo's own resets, so
// players already know them.

const RESET_HOUR_UTC = 18;
const WEEKLY_RESET_DAY = 2; // 0 = Sunday ... 2 = Tuesday
const DAY_MS = 24 * 60 * 60 * 1000;

export function periodBounds(period: RotationPeriod, now = new Date()) {
  // Today's reset moment; if it hasn't happened yet, the period began yesterday.
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), RESET_HOUR_UTC));
  if (start > now) start.setTime(start.getTime() - DAY_MS);
  if (period === "weekly") {
    // Step back to the most recent reset day.
    const daysBack = (start.getUTCDay() - WEEKLY_RESET_DAY + 7) % 7;
    start.setTime(start.getTime() - daysBack * DAY_MS);
  }
  const end = new Date(start.getTime() + (period === "daily" ? 1 : 7) * DAY_MS);
  return { start, end };
}

// ---------------------------------------------------------------------------
// What a set looks like and what it pays.

// Set sizes and points live in shared/challenge-rules.ts (the site shows them too).

// The pool challenges are drawn from. `targets` = [easy, medium, hard].
// Templates in the same `group` never appear in one set together (no
// "Win 3 matches" next to "Win 2 ranked matches").
type Template = {
  id: string;
  group?: string;
  kind: "stat" | "medal" | "wins" | "matches";
  metricKey?: string; // stat key, or medal nameId
  rankedOnly?: boolean;
  targets: Record<RotationPeriod, [number, number, number]>;
};

const stat = (key: StatKey, daily: Template["targets"]["daily"], weekly: Template["targets"]["weekly"]): Template => ({
  id: key,
  kind: "stat",
  metricKey: key,
  targets: { daily, weekly },
});
const medal = (name: string, nameId: number, daily: Template["targets"]["daily"], weekly: Template["targets"]["weekly"]): Template => ({
  id: `medal:${name}`,
  group: "medal", // at most one medal challenge per set: they depend on game mode
  kind: "medal",
  metricKey: String(nameId),
  targets: { daily, weekly },
});

const TEMPLATES: Template[] = [
  stat("kills", [15, 30, 50], [100, 200, 350]),
  stat("assists", [8, 15, 25], [50, 100, 175]),
  stat("headshots", [8, 15, 25], [50, 100, 175]),
  stat("damage", [3_000, 6_000, 10_000], [20_000, 40_000, 70_000]),
  stat("melee", [3, 6, 10], [20, 40, 70]),
  stat("grenades", [2, 4, 7], [15, 30, 50]),
  stat("powerWeapons", [3, 6, 10], [20, 40, 70]),
  { id: "wins", group: "wins", kind: "wins", targets: { daily: [1, 3, 5], weekly: [8, 15, 25] } },
  { id: "rankedWins", group: "wins", kind: "wins", rankedOnly: true, targets: { daily: [1, 2, 4], weekly: [5, 10, 18] } },
  { id: "matches", kind: "matches", targets: { daily: [2, 4, 6], weekly: [10, 20, 35] } },
  medal("Killing Spree", 2780740615, [1, 3, 5], [8, 15, 25]),
  medal("Double Kill", 622331684, [3, 6, 10], [20, 40, 70]),
  medal("Triple Kill", 2063152177, [1, 2, 4], [4, 8, 15]),
  medal("Perfect", 1512363953, [1, 3, 5], [5, 12, 20]),
  medal("Back Smack", 548533137, [1, 2, 4], [5, 10, 18]),
  medal("Stick", 3655682764, [1, 2, 4], [5, 10, 18]),
  medal("Reversal", 2123530881, [1, 3, 5], [5, 12, 20]),
];

// ---------------------------------------------------------------------------
// Seeded randomness: the same seed always gives the same "random" numbers.

function hashString(s: string) {
  // FNV-1a: turns any text into a 32-bit number.
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seededRandom(seed: number) {
  // mulberry32: a tiny, well-known generator. Returns numbers in [0, 1).
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick this period's challenges. Pure: same period in, same set out.
function generateSet(period: RotationPeriod, start: Date, end: Date) {
  const random = seededRandom(hashString(`${period}:${start.toISOString()}`));
  // Shuffle a copy of the pool (Fisher-Yates), then take templates in order,
  // skipping any whose group is already used.
  const pool = [...TEMPLATES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked: Template[] = [];
  const usedGroups = new Set<string>();
  for (const t of pool) {
    if (picked.length === LAYOUT[period].length) break;
    if (t.group && usedGroups.has(t.group)) continue;
    if (t.group) usedGroups.add(t.group);
    picked.push(t);
  }

  return LAYOUT[period].map((difficulty, slot) => {
    const t = picked[slot];
    return {
      period,
      periodStart: start,
      periodEnd: end,
      slot,
      template: t.id,
      kind: t.kind,
      metricKey: t.metricKey ?? null,
      target: t.targets[period][["easy", "medium", "hard"].indexOf(difficulty)],
      rankedOnly: t.rankedOnly ?? false,
      difficulty,
      points: POINTS[period][difficulty],
    };
  });
}

// The current set for a period, creating it if this is the first look.
async function ensureSet(period: RotationPeriod) {
  const { start, end } = periodBounds(period);
  const where = { period, periodStart: start };
  let rows = await prisma.rotatingChallenge.findMany({ where, orderBy: { slot: "asc" } });
  if (rows.length < LAYOUT[period].length) {
    // skipDuplicates: if another request created it a moment ago, keep theirs.
    await prisma.rotatingChallenge.createMany({ data: generateSet(period, start, end), skipDuplicates: true });
    rows = await prisma.rotatingChallenge.findMany({ where, orderBy: { slot: "asc" } });
  }
  return { start, end, rows };
}

// ---------------------------------------------------------------------------
// Progress: the same counting rules as 1v1 challenges.

// What one match adds toward this challenge.
function valueIn(c: RotatingChallenge, m: MatchResult) {
  const stats = m.stats as Record<string, number>;
  const medals = m.medals as Record<string, number>;
  switch (c.kind) {
    case "stat":
      return c.metricKey && isStatKey(c.metricKey) ? (stats[STATS[c.metricKey].field] ?? 0) : 0;
    case "medal":
      return medals[c.metricKey ?? ""] ?? 0;
    case "wins":
      return m.outcome === 2 ? 1 : 0;
    case "matches":
      return m.outcome === 4 ? 0 : 1; // leaving early doesn't count
    default:
      return 0;
  }
}

// This player's total toward a challenge, from matches inside its window.
function progressOf(c: RotatingChallenge, matches: MatchResult[]) {
  return matches
    .filter((m) => m.startTime >= c.periodStart && m.endTime <= c.periodEnd && (!c.rankedOnly || m.ranked))
    .reduce((sum, m) => sum + valueIn(c, m), 0);
}

// Read the player's new matches from Halo (if we can), then return every
// saved match that could count toward challenges starting at `since`.
async function loadMatches(xuid: string, since: Date) {
  let syncError: string | null = null;
  try {
    await syncPlayerMatches(xuid, since);
  } catch (error) {
    console.error("Match sync failed:", error);
    syncError = "Couldn't reach Halo just now. Showing the matches we already have.";
  }
  const matches = await getSavedMatches([xuid], since, new Date());
  return { matches, syncError };
}

// "Get 30 kills", "Earn 3× Killing Spree", "Win 2 ranked matches"
function titleOf(c: RotatingChallenge, medalNames: Map<string, string>) {
  const n = c.target.toLocaleString();
  const plural = (word: string) => (c.target === 1 ? word : `${word}es`);
  switch (c.kind) {
    case "stat":
      return `Get ${n} ${c.metricKey && isStatKey(c.metricKey) ? STATS[c.metricKey].label.toLowerCase() : "?"}`;
    case "medal":
      return `Earn ${n}× ${medalNames.get(c.metricKey ?? "") ?? "medal"}`;
    case "wins":
      return `Win ${n} ${c.rankedOnly ? "ranked " : ""}${plural("match")}`;
    case "matches":
      return `Play ${n} ${plural("match")} to the end`;
    default:
      return "?";
  }
}

// ---------------------------------------------------------------------------
// What the page needs.

export async function getRotatingChallengesFor(user: { id: string; xuid: string }) {
  const [daily, weekly] = await Promise.all([ensureSet("daily"), ensureSet("weekly")]);
  const all = [...daily.rows, ...weekly.rows];

  // The weekly set always started at or before the daily one: one sync covers both.
  const { matches, syncError } = await loadMatches(user.xuid, weekly.start);

  const [claims, medals] = await Promise.all([
    prisma.rotatingChallengeClaim.findMany({ where: { userId: user.id, challengeId: { in: all.map((c) => c.id) } } }),
    prisma.medal.findMany({
      where: { nameId: { in: all.filter((c) => c.kind === "medal").map((c) => BigInt(c.metricKey!)) } },
    }),
  ]);
  const claimed = new Map(claims.map((c) => [c.challengeId, c.claimedAt]));
  const medalNames = new Map(medals.map((m) => [String(m.nameId), m.name]));
  const medalSprites = new Map(medals.map((m) => [String(m.nameId), m.spriteIndex]));

  const present = (c: RotatingChallenge) => {
    const progress = progressOf(c, matches);
    return {
      id: c.id,
      title: titleOf(c, medalNames),
      kind: c.kind,
      rankedOnly: c.rankedOnly,
      difficulty: c.difficulty,
      points: c.points,
      target: c.target,
      progress: Math.min(progress, c.target),
      complete: progress >= c.target,
      claimedAt: claimed.get(c.id) ?? null,
      medalSpriteIndex: c.kind === "medal" ? (medalSprites.get(c.metricKey ?? "") ?? null) : null,
    };
  };

  return {
    daily: { start: daily.start, end: daily.end, challenges: daily.rows.map(present) },
    weekly: { start: weekly.start, end: weekly.end, challenges: weekly.rows.map(present) },
    syncError,
  };
}

// ---------------------------------------------------------------------------
// Claiming: re-check against Halo's data, then record the claim and the
// points together.

export class ClaimError extends Error {}

export async function claimRotatingChallenge(user: { id: string; xuid: string }, challengeId: string) {
  const c = await prisma.rotatingChallenge.findUnique({ where: { id: challengeId } });
  if (!c) throw new ClaimError("Challenge not found.");
  if (c.periodEnd <= new Date()) throw new ClaimError("This challenge has ended.");

  // Never trust the browser's progress bar: count again from match data.
  const { matches } = await loadMatches(user.xuid, c.periodStart);
  if (progressOf(c, matches) < c.target) throw new ClaimError("Not finished yet.");

  const medal = c.kind === "medal" ? await prisma.medal.findUnique({ where: { nameId: BigInt(c.metricKey!) } }) : null;
  const title = titleOf(c, new Map(medal ? [[c.metricKey!, medal.name]] : []));
  const label = c.period === "daily" ? "Daily" : "Weekly";

  try {
    // A transaction: the claim and its points are saved together, or not at all.
    return await prisma.$transaction(async (tx) => {
      const claim = await tx.rotatingChallengeClaim.create({ data: { userId: user.id, challengeId: c.id } });
      await tx.pointsEntry.create({
        data: { userId: user.id, amount: c.points, reason: "challenge_claim", description: `${label}: ${title}`, claimId: claim.id },
      });
      return { points: c.points };
    });
  } catch (error) {
    // P2002 = the (user, challenge) pair already exists: claimed before.
    if ((error as { code?: string }).code === "P2002") throw new ClaimError("Already claimed.");
    throw error;
  }
}
