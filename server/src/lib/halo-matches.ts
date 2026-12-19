import type { MatchResult } from "../generated/prisma/client";
import { getMatchStats, getPlayerMatches, getPlaylist, MatchType, type HaloAccount, type MatchStats } from "./halo-api";
import { getServiceHaloAccount } from "./halo-service-account";
import prisma from "./prisma";

const PAGE_SIZE = 25; // the most Halo returns per history request
const MAX_PAGES = 8; // never walk back more than 200 matches
const RECHECK_MS = 2 * 60 * 1000; // ask Halo for a player's new matches at most every 2 minutes

// When we last synced each player, so reloading a page over and over doesn't
// hit Halo every time. `since` is how far back that sync went.
const lastSync = new Map<string, { at: number; since: number }>();
// Whether a playlist is ranked (has CSR). Playlists don't change: keep in memory.
const rankedPlaylists = new Map<string, boolean>();

// Make sure match_results holds every matchmade match this player has played
// since `since`. Halo lists history newest first with no date filter, so we
// page backwards until we pass `since`, and only download stats for matches
// we don't already have.
export async function syncPlayerMatches(xuid: string, since: Date) {
  if (xuid.startsWith("test-")) return; // seeded fake players have no Halo data

  const last = lastSync.get(xuid);
  if (last && Date.now() - last.at < RECHECK_MS && last.since <= since.getTime()) return;

  const account = await getServiceHaloAccount();
  const newMatchIds: string[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const history = await getPlayerMatches(account, xuid, MatchType.Matchmaking, PAGE_SIZE, page * PAGE_SIZE);
    const recent = history.filter((m) => new Date(m.MatchInfo.StartTime) >= since);

    if (recent.length > 0) {
      const ids = recent.map((m) => m.MatchId);
      const saved = await prisma.matchResult.findMany({
        where: { xuid, matchId: { in: ids } },
        select: { matchId: true },
      });
      const have = new Set(saved.map((r) => r.matchId));
      newMatchIds.push(...ids.filter((id) => !have.has(id)));
    }

    // Stop once this page reached matches older than `since`, or Halo ran out.
    if (recent.length < history.length || history.length < PAGE_SIZE) break;
  }

  // One request per new match. One at a time on purpose: Halo rate-limits.
  for (const matchId of newMatchIds) {
    await saveMatch(account, await getMatchStats(account, matchId));
  }

  lastSync.set(xuid, { at: Date.now(), since: since.getTime() });
}

// Save one row per Halo Challenges user who played in the match.
async function saveMatch(account: HaloAccount, match: MatchStats) {
  const xuidOf = (playerId: string) => /^xuid\((\d+)\)$/.exec(playerId)?.[1]; // bots look like "bid(...)"
  const humans = match.Players.flatMap((p) => {
    const xuid = xuidOf(p.PlayerId);
    return xuid ? [{ p, xuid }] : [];
  });
  if (humans.length === 0) return;

  const ourUsers = await prisma.user.findMany({
    where: { xuid: { in: humans.map((h) => h.xuid) } },
    select: { xuid: true },
  });
  const ours = new Set(ourUsers.map((u) => u.xuid));

  const playlistId = match.MatchInfo.Playlist?.AssetId ?? null;
  const ranked = playlistId ? await isRankedPlaylist(account, playlistId) : false;

  const rows = humans
    .filter((h) => ours.has(h.xuid))
    .map(({ p, xuid }) => {
      // A player who switched teams mid-match has one entry per team: add them up.
      const stats: Record<string, number> = {};
      const medals: Record<string, number> = {};
      for (const { Stats } of p.PlayerTeamStats) {
        for (const [key, value] of Object.entries(Stats.CoreStats)) {
          if (typeof value === "number") stats[key] = (stats[key] ?? 0) + value;
        }
        for (const m of Stats.CoreStats.Medals ?? []) medals[m.NameId] = (medals[m.NameId] ?? 0) + m.Count;
      }
      return {
        matchId: match.MatchId,
        xuid,
        startTime: new Date(match.MatchInfo.StartTime),
        endTime: new Date(match.MatchInfo.EndTime),
        playlistId,
        ranked,
        teamId: p.LastTeamId,
        outcome: p.Outcome,
        stats,
        medals,
      };
    });

  if (rows.length > 0) await prisma.matchResult.createMany({ data: rows, skipDuplicates: true });
}

async function isRankedPlaylist(account: HaloAccount, playlistId: string) {
  let ranked = rankedPlaylists.get(playlistId);
  if (ranked === undefined) {
    ranked = (await getPlaylist(account, playlistId)).HasCsr;
    rankedPlaylists.set(playlistId, ranked);
  }
  return ranked;
}

// Saved matches for these players between two times, oldest first.
export function getSavedMatches(xuids: string[], from: Date, to: Date): Promise<MatchResult[]> {
  return prisma.matchResult.findMany({
    where: { xuid: { in: xuids }, startTime: { gte: from }, endTime: { lte: to } },
    orderBy: { startTime: "asc" },
  });
}
