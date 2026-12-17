import { isStatKey, STATS } from "../../../shared/challenge-rules";
import type { Challenge, MatchResult } from "../generated/prisma/client";
import { getSavedMatches, syncPlayerMatches } from "./halo-matches";

// One counted match, with what it added. Lets the page show the working:
// "+8 → 8, +9 → 17, +6 → 23".
export type MatchLine = {
  matchId: string;
  startTime: Date;
  endTime: Date;
  outcome: number; // 1 tie, 2 win, 3 loss, 4 did not finish
  ranked: boolean;
  kills: number;
  deaths: number;
  assists: number;
  value: number; // what this match added (kills, medals, or 1 for a win)
  total: number | null; // running total after this match (null for "best single match")
  reachedTarget: boolean; // the match that hit the target
};

export type PlayerProgress = {
  value: number; // total, best match, or wins, depending on the format
  matchesCounted: number;
  matches: MatchLine[]; // oldest first
  reachedAt: Date | null; // when they hit the target (null = not yet)
  // Their number at the end of the match where they hit the target. Used to
  // break a tie when both players hit it in matches that ended together.
  valueAtReach: number | null;
};

export type ChallengeProgress = {
  challenger: PlayerProgress;
  opponent: PlayerProgress;
  goal: number; // what a full bar means
  // Whoever hit the target first. For "most over N matches", whoever is ahead
  // once both players have played all N.
  leaderId: string | null;
  syncError: string | null; // set if Halo couldn't be reached (we still show saved data)
};

type Players = { challenger: { id: string; xuid: string }; opponent: { id: string; xuid: string } };

// Fetch any new matches from Halo, then work out both players' progress.
export async function getChallengeProgress(c: Challenge, players: Players): Promise<ChallengeProgress | null> {
  if (!c.acceptedAt || !c.deadline) return null; // not started
  const xuids = [players.challenger.xuid, players.opponent.xuid];

  let syncError: string | null = null;
  try {
    // Both players at once: neither request depends on the other.
    await Promise.all(xuids.map((x) => syncPlayerMatches(x, c.acceptedAt!)));
  } catch (error) {
    console.error("Match sync failed:", error);
    syncError = "Couldn't reach Halo just now. Showing the matches we already have.";
  }

  const matches = await getSavedMatches(xuids, c.acceptedAt, c.deadline);
  return { ...computeProgress(c, players, matches), syncError };
}

// The rules for each format. Pure: same inputs, same answer, no Halo calls.
// That makes it easy to reason about and reusable by the verification job.
export function computeProgress(c: Challenge, players: Players, all: MatchResult[]): Omit<ChallengeProgress, "syncError"> {
  const matches = all.filter((m) => c.playlist === "any" || (c.playlist === "ranked") === m.ranked);
  const mine = (xuid: string) => matches.filter((m) => m.xuid === xuid); // oldest first

  const valueIn = (m: MatchResult) => {
    const medals = m.medals as Record<string, number>;
    const stats = m.stats as Record<string, number>;
    if (c.metricKind === "medal") return medals[c.metricKey!] ?? 0;
    if (c.metricKey && isStatKey(c.metricKey)) return stats[STATS[c.metricKey].field] ?? 0;
    return 0;
  };

  const line = (m: MatchResult, value: number, total: number | null, reachedTarget: boolean): MatchLine => {
    const stats = m.stats as Record<string, number>;
    return {
      matchId: m.matchId,
      startTime: m.startTime,
      endTime: m.endTime,
      outcome: m.outcome,
      ranked: m.ranked,
      kills: stats.Kills ?? 0,
      deaths: stats.Deaths ?? 0,
      assists: stats.Assists ?? 0,
      value,
      total,
      reachedTarget,
    };
  };

  const target = c.target ?? 0;
  let challenger: PlayerProgress;
  let opponent: PlayerProgress;
  let goal = target;

  switch (c.format) {
    case "first_to": {
      // Running total; note the match where it crossed the target.
      const run = (xuid: string): PlayerProgress => {
        let value = 0;
        let reachedAt: Date | null = null;
        let valueAtReach: number | null = null;
        const ms = mine(xuid);
        const lines: MatchLine[] = [];
        for (const m of ms) {
          const added = valueIn(m);
          value += added;
          const crossed = !reachedAt && value >= target;
          if (crossed) {
            reachedAt = m.endTime;
            valueAtReach = value;
          }
          lines.push(line(m, added, value, crossed));
          if (crossed) break; // target reached: later matches don't matter
        }
        return { value, matchesCounted: lines.length, matches: lines, reachedAt, valueAtReach };
      };
      challenger = run(players.challenger.xuid);
      opponent = run(players.opponent.xuid);
      break;
    }
    case "single_match": {
      // Best single match; note the first match that hit the target.
      const run = (xuid: string): PlayerProgress => {
        const all = mine(xuid);
        const hit = all.find((m) => valueIn(m) >= target);
        // Stop at the first match that hit the target: later matches don't matter.
        const ms = hit ? all.slice(0, all.indexOf(hit) + 1) : all;
        return {
          value: Math.max(0, ...ms.map(valueIn)),
          matchesCounted: ms.length,
          matches: ms.map((m) => line(m, valueIn(m), null, m === hit)),
          reachedAt: hit?.endTime ?? null,
          valueAtReach: hit ? valueIn(hit) : null,
        };
      };
      challenger = run(players.challenger.xuid);
      opponent = run(players.opponent.xuid);
      break;
    }
    case "most_over_matches": {
      // Only each player's first N matches after accepting count.
      const n = c.matchCount ?? 0;
      const run = (xuid: string): PlayerProgress => {
        const ms = mine(xuid).slice(0, n);
        const done = ms.length >= n;
        let value = 0;
        const lines = ms.map((m) => {
          value += valueIn(m);
          return line(m, valueIn(m), value, false);
        });
        return { value, matchesCounted: ms.length, matches: lines, reachedAt: done ? ms[n - 1].endTime : null, valueAtReach: done ? value : null };
      };
      challenger = run(players.challenger.xuid);
      opponent = run(players.opponent.xuid);
      // No fixed target: the bar compares the two players to each other.
      goal = Math.max(challenger.value, opponent.value, 1);
      const bothDone = challenger.reachedAt && opponent.reachedAt;
      const leaderId = !bothDone || challenger.value === opponent.value
        ? null
        : challenger.value > opponent.value ? players.challenger.id : players.opponent.id;
      return { challenger, opponent, goal, leaderId };
    }
    case "head_to_head": {
      // Matches both played, on opposing teams. A win is outcome 2.
      const theirs = new Map(mine(players.opponent.xuid).map((m) => [m.matchId, m]));
      const shared = mine(players.challenger.xuid)
        .map((a) => ({ a, b: theirs.get(a.matchId) }))
        .filter((s): s is { a: MatchResult; b: MatchResult } => !!s.b && s.a.teamId !== s.b.teamId);
      const run = (side: "a" | "b"): PlayerProgress => {
        // Only one side can win a shared match, so two players can never
        // reach the target in the same match: no tie-break needed here.
        let value = 0;
        let reachedAt: Date | null = null;
        const lines: MatchLine[] = [];
        for (const s of shared) {
          const won = s[side].outcome === 2 ? 1 : 0;
          value += won;
          const crossed = !reachedAt && value >= target;
          if (crossed) reachedAt = s[side].endTime;
          lines.push(line(s[side], won, value, crossed));
          if (crossed) break; // target reached: later matches don't matter
        }
        return { value, matchesCounted: lines.length, matches: lines, reachedAt, valueAtReach: reachedAt ? value : null };
      };
      challenger = run("a");
      opponent = run("b");
      break;
    }
  }

  return { challenger, opponent, goal, leaderId: firstToReach(challenger, opponent, players) };
}

// Whoever's target-reaching match ended first leads (and wins once verified).
// Tie-break: if those matches ended at the same moment (usually the same
// match), the higher number at the end of it wins. Still equal = draw (null).
function firstToReach(a: PlayerProgress, b: PlayerProgress, players: Players): string | null {
  const ta = a.reachedAt?.getTime() ?? Infinity;
  const tb = b.reachedAt?.getTime() ?? Infinity;
  if (ta !== tb) return ta < tb ? players.challenger.id : players.opponent.id;
  if (ta === Infinity) return null; // neither has reached it yet
  const va = a.valueAtReach ?? 0;
  const vb = b.valueAtReach ?? 0;
  if (va === vb) return null;
  return va > vb ? players.challenger.id : players.opponent.id;
}
