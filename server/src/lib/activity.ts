import { ACHIEVEMENTS_BY_ID, TIER_NAMES } from "../../../shared/achievements";
import { ROTATION_LAYOUT } from "../../../shared/challenge-rules";
import { describeRow } from "./challenges";
import prisma from "./prisma";

// The friends activity feed: recent things that happened to you and your
// friends. Nothing extra is stored for it; every event is read back from data
// the app already keeps (finished challenges, achievement unlocks, claims,
// friendships), then the four lists are merged by time.

const WINDOW_DAYS = 30;

type ActivityPlayer = { xuid: string; gamertag: string; gamerpicUrl: string | null };

export type ActivityItem = { id: string; at: Date } & (
  | {
      kind: "duel";
      // Only set when the viewer played in it: challenge pages are private to
      // the two players, so other people's 1v1s link to profiles instead.
      challengeId: string | null;
      result: "win" | "forfeit" | "draw" | "expired";
      winner: ActivityPlayer | null; // null for draws and expired
      players: [ActivityPlayer, ActivityPlayer]; // [winner, loser] when there's a winner
      description: string; // "First to 25 kills within 7 days"
      stakePoints: number | null; // each player's stake; the winner took both
    }
  | {
      kind: "achievement";
      player: ActivityPlayer;
      achievement: { id: string; name: string; icon: string; tier: number; tierName: string };
      count: number; // tiers unlocked in this batch (1 for a single unlock)
    }
  | {
      kind: "claims";
      player: ActivityPlayer;
      period: "daily" | "weekly";
      count: number; // challenges claimed from this set
      size: number; // how many the set has (3 dailies, 5 weeklies)
      points: number;
    }
  | { kind: "friends"; players: [ActivityPlayer, ActivityPlayer] }
);

const playerSelect = { id: true, xuid: true, gamertag: true, gamerpicUrl: true } as const;
const toPlayer = (u: { xuid: string; gamertag: string; gamerpicUrl: string | null }): ActivityPlayer => ({
  xuid: u.xuid,
  gamertag: u.gamertag,
  gamerpicUrl: u.gamerpicUrl,
});

// You plus your accepted friends: whose activity you see.
async function circleOf(meId: string) {
  const friendships = await prisma.friendship.findMany({
    where: { status: "accepted", OR: [{ requesterId: meId }, { addresseeId: meId }] },
    select: { requesterId: true, addresseeId: true },
  });
  return [meId, ...friendships.map((f) => (f.requesterId === meId ? f.addresseeId : f.requesterId))];
}

export async function getActivityFor(meId: string, limit: number): Promise<ActivityItem[]> {
  const ids = await circleOf(meId);
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);

  // Each source fetches at most `limit` of its own newest events; after the
  // merge only the newest `limit` overall are kept.
  const [duels, achievements, claims, friends] = await Promise.all([
    duelEvents(meId, ids, since, limit),
    achievementEvents(ids, since, limit),
    claimEvents(ids, since, limit),
    friendEvents(ids, since, limit),
  ]);
  return [...duels, ...achievements, ...claims, ...friends]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit);
}

async function duelEvents(meId: string, ids: string[], since: Date, limit: number): Promise<ActivityItem[]> {
  const rows = await prisma.challenge.findMany({
    where: {
      status: { in: ["completed", "expired"] },
      completedAt: { gte: since },
      OR: [{ challengerId: { in: ids } }, { opponentId: { in: ids } }],
    },
    include: { challenger: { select: playerSelect }, opponent: { select: playerSelect } },
    orderBy: { completedAt: "desc" },
    take: limit,
  });
  return Promise.all(
    rows.map(async (c): Promise<ActivityItem> => {
      const winner = c.winnerId === c.challengerId ? c.challenger : c.winnerId === c.opponentId ? c.opponent : null;
      const loser = winner && (winner.id === c.challengerId ? c.opponent : c.challenger);
      const result = c.status === "expired" ? "expired" : !winner ? "draw" : c.forfeitedById ? "forfeit" : "win";
      const involved = c.challengerId === meId || c.opponentId === meId;
      return {
        id: `duel:${c.id}`,
        at: c.completedAt!,
        kind: "duel",
        challengeId: involved ? c.id : null,
        result,
        winner: winner && toPlayer(winner),
        players: winner && loser ? [toPlayer(winner), toPlayer(loser)] : [toPlayer(c.challenger), toPlayer(c.opponent)],
        description: await describeRow(prisma, c),
        stakePoints: c.betPoints,
      };
    }),
  );
}

// Achievements unlock in batches (a profile visit can unlock dozens at once),
// so unlocks by one player in the same minute become one event, named after
// the highest tier in the batch.
async function achievementEvents(ids: string[], since: Date, limit: number): Promise<ActivityItem[]> {
  const rows = await prisma.$queryRaw<
    { user_id: string; at: Date; n: bigint; best_id: string; best_tier: number }[]
  >`
    SELECT user_id, date_trunc('minute', unlocked_at) AS at, COUNT(*) AS n,
           (array_agg(achievement_id ORDER BY tier DESC, unlocked_at))[1] AS best_id,
           MAX(tier) AS best_tier
    FROM user_achievements
    WHERE user_id = ANY(${ids}::uuid[]) AND unlocked_at >= ${since}
    GROUP BY user_id, date_trunc('minute', unlocked_at)
    ORDER BY at DESC
    LIMIT ${limit}`;
  const users = await usersById(rows.map((r) => r.user_id));
  return rows.flatMap((r): ActivityItem[] => {
    const a = ACHIEVEMENTS_BY_ID.get(r.best_id);
    const u = users.get(r.user_id);
    if (!a || !u) return []; // an achievement removed from the catalog
    return [
      {
        id: `ach:${r.user_id}:${r.at.toISOString()}`,
        at: r.at,
        kind: "achievement",
        player: toPlayer(u),
        achievement: { id: a.id, name: a.name, icon: a.icon, tier: r.best_tier, tierName: TIER_NAMES[r.best_tier - 1] },
        count: Number(r.n),
      },
    ];
  });
}

// Claims are grouped per player per set: "claimed 2 of 3 dailies".
async function claimEvents(ids: string[], since: Date, limit: number): Promise<ActivityItem[]> {
  const rows = await prisma.$queryRaw<
    { user_id: string; period: "daily" | "weekly"; period_start: Date; n: bigint; points: bigint; at: Date }[]
  >`
    SELECT c.user_id, r.period::text AS period, r.period_start, COUNT(*) AS n, SUM(r.points) AS points,
           MAX(c.claimed_at) AS at
    FROM rotating_challenge_claims c
    JOIN rotating_challenges r ON r.id = c.challenge_id
    WHERE c.user_id = ANY(${ids}::uuid[]) AND c.claimed_at >= ${since}
    GROUP BY c.user_id, r.period, r.period_start
    ORDER BY at DESC
    LIMIT ${limit}`;
  const users = await usersById(rows.map((r) => r.user_id));
  return rows.flatMap((r): ActivityItem[] => {
    const u = users.get(r.user_id);
    if (!u) return [];
    return [
      {
        id: `claims:${r.user_id}:${r.period}:${r.period_start.toISOString()}`,
        at: r.at,
        kind: "claims",
        player: toPlayer(u),
        period: r.period,
        count: Number(r.n),
        size: ROTATION_LAYOUT[r.period].length,
        points: Number(r.points),
      },
    ];
  });
}

async function friendEvents(ids: string[], since: Date, limit: number): Promise<ActivityItem[]> {
  const rows = await prisma.friendship.findMany({
    where: {
      status: "accepted",
      acceptedAt: { gte: since },
      OR: [{ requesterId: { in: ids } }, { addresseeId: { in: ids } }],
    },
    include: { requester: { select: playerSelect }, addressee: { select: playerSelect } },
    orderBy: { acceptedAt: "desc" },
    take: limit,
  });
  return rows.map((f) => ({
    id: `friends:${f.id}`,
    at: f.acceptedAt!,
    kind: "friends",
    players: [toPlayer(f.requester), toPlayer(f.addressee)],
  }));
}

async function usersById(ids: string[]) {
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: playerSelect });
  return new Map(users.map((u) => [u.id, u]));
}
