import type { CareerRank, PlayerRank } from "../generated/prisma/client";
import { careerRankName } from "./career-ranks";
import { getServiceHaloClient, haloServiceFetch } from "./halo-service-account";
import prisma from "./prisma";

export const RANKED_ARENA_PLAYLIST = "edfef3ac-9cbe-4fa2-b949-8f29deafd483";
const STALE_AFTER_MS = 15 * 60 * 1000; // re-fetch ranks older than 15 minutes
const BATCH = 20; // players per Halo request

// What the browser gets for each player: everything a rank badge needs.
export type RankSummary = {
  career: { rank: number; name: string; xp: number; xpRequired: number } | null;
  csr: { value: number; tier: string; subTier: number; placementLeft: number } | null;
  fetchedAt: string | null;
};

type CareerRankResponse = {
  RewardTracks: { Id: string; Result?: { CurrentProgress?: { Rank: number; PartialProgress: number } } }[];
};

// Fetch fresh ranks from Halo for these players and save them.
async function fetchAndStore(players: { id: string; xuid: string }[]) {
  const halo = getServiceHaloClient();

  for (let i = 0; i < players.length; i += BATCH) {
    const batch = players.slice(i, i + BATCH);
    const xuids = batch.map((p) => p.xuid);
    const query = xuids.map((x) => `players=xuid(${x})`).join("&");

    // Both requests at once: they don't depend on each other.
    const [csrs, career] = await Promise.all([
      halo.getPlaylistCsr(RANKED_ARENA_PLAYLIST, xuids),
      haloServiceFetch(`https://economy.svc.halowaypoint.com/hi/careerranks/careerRank1?${query}`, {
        clearance: true,
      }).then((r) => r.json() as Promise<CareerRankResponse>),
    ]);

    await prisma.$transaction(
      batch.map((p) => {
        const id = `xuid(${p.xuid})`;
        const csr = csrs.find((c) => c.Id === id)?.Result?.Current;
        const progress = career.RewardTracks.find((t) => t.Id === id)?.Result?.CurrentProgress;
        const data = {
          careerRank: progress?.Rank ?? null,
          careerXp: progress?.PartialProgress ?? null,
          csrValue: csr?.Value ?? null,
          csrTier: csr?.Tier ?? null,
          csrSubTier: csr?.SubTier ?? null,
          csrPlacementLeft: csr?.MeasurementMatchesRemaining ?? null,
          fetchedAt: new Date(),
        };
        return prisma.playerRank.upsert({ where: { userId: p.id }, create: { userId: p.id, ...data }, update: data });
      }),
    );
  }
}

function summarize(ranks: PlayerRank | null, career: CareerRank | undefined): RankSummary {
  return {
    career:
      career && ranks?.careerRank != null
        ? { rank: career.rank, name: careerRankName(career), xp: ranks.careerXp ?? 0, xpRequired: career.xpRequired }
        : null,
    csr:
      ranks && ranks.csrValue != null
        ? {
            value: ranks.csrValue,
            tier: ranks.csrTier ?? "",
            subTier: ranks.csrSubTier ?? 0,
            placementLeft: ranks.csrPlacementLeft ?? 0,
          }
        : null,
    fetchedAt: ranks?.fetchedAt.toISOString() ?? null,
  };
}

// Ranks for several users, keyed by user id. Uses saved ranks when they're
// fresh; refreshes stale or missing ones from Halo first. If Halo is down,
// falls back to whatever we last saved rather than failing the request.
export async function getPlayerRanks(userIds: string[]): Promise<Map<string, RankSummary>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map();

  const load = () => prisma.user.findMany({ where: { id: { in: ids } }, include: { playerRank: true } });
  let users = await load();

  const stale = users.filter((u) => !u.playerRank || Date.now() - u.playerRank.fetchedAt.getTime() > STALE_AFTER_MS);
  // Test players (xuid "test-…") aren't real Xbox accounts; skip them.
  const toFetch = stale.filter((u) => !u.xuid.startsWith("test-"));
  if (toFetch.length > 0) {
    try {
      await fetchAndStore(toFetch);
      users = await load();
    } catch (error) {
      console.error("Rank refresh failed; using saved ranks", error);
    }
  }

  // Look up the career rank names in one query (not one per player).
  const rankNumbers = users.map((u) => u.playerRank?.careerRank).filter((r): r is number => r != null);
  const careers = await prisma.careerRank.findMany({ where: { rank: { in: rankNumbers } } });
  const careerByRank = new Map(careers.map((c) => [c.rank, c]));

  return new Map(
    users.map((u) => [u.id, summarize(u.playerRank, careerByRank.get(u.playerRank?.careerRank ?? -1))]),
  );
}
