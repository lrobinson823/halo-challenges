import { Prisma } from "../generated/prisma/client";
import { TIER_SCORE } from "../../../shared/achievements";
import prisma from "./prisma";

export type LeaderboardScope = "everyone" | "friends";

// What a board ranks by. Each one is a number per player, computed in SQL.
//   points: current points balance (the sum of all points history)
//   score:  achievement score (each unlocked tier is worth TIER_SCORE points)
//   wins:   1v1 challenges won
//   month:  net points gained since the 1st of this month (UTC), so new
//           players get a fresh shot every month
export const LEADERBOARD_KINDS = ["points", "score", "wins", "month"] as const;
export type LeaderboardKind = (typeof LEADERBOARD_KINDS)[number];

export type LeaderboardEntry = {
  rank: number;
  xuid: string; // the page links to /players/:xuid; internal user ids stay private
  gamertag: string;
  gamerpicUrl: string | null;
  value: number; // the number this board ranks by
  points: number; // balance, shown as a second column on some boards
  wins: number; // 1v1 challenges won
};

type Row = {
  rank: bigint;
  user_id: string;
  xuid: string;
  gamertag: string;
  gamerpic_url: string | null;
  value: bigint;
  points: bigint;
  wins: bigint;
};

// The SQL for each kind's value. `u` is the users row. Every expression is a
// fixed piece of SQL picked from this table, never built from user input.
function valueSql(by: LeaderboardKind): Prisma.Sql {
  switch (by) {
    case "points":
      return Prisma.sql`COALESCE((SELECT SUM(p.amount) FROM points_entries p WHERE p.user_id = u.id), 0)`;
    case "wins":
      return Prisma.sql`(SELECT COUNT(*) FROM challenges c WHERE c.winner_id = u.id)`;
    case "score":
      // Postgres arrays are 1-based, and tiers are numbered from 1, so
      // (ARRAY[10,20,...])[tier] looks up the tier's score directly.
      return Prisma.sql`COALESCE((SELECT SUM((ARRAY[${Prisma.join([...TIER_SCORE])}]::int[])[a.tier])
                                  FROM user_achievements a WHERE a.user_id = u.id), 0)`;
    case "month":
      // Net change, so a stake you hold and then win counts once (-300, +600 = +300).
      return Prisma.sql`COALESCE((SELECT SUM(p.amount) FROM points_entries p
                                  WHERE p.user_id = u.id
                                    AND p.created_at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'), 0)`;
  }
}

// Ranks players by one of the LEADERBOARD_KINDS.
//
// One SQL query does it all. RANK() is a window function: it numbers rows in
// value order without collapsing them, and gives ties the same number
// (1, 2, 2, 4). We rank everyone first, then keep the top `limit` rows plus the
// viewer's own row, so "you're #37" works even when you're not on the board.
export async function getLeaderboard(opts: {
  scope: LeaderboardScope;
  by: LeaderboardKind;
  viewerId?: string;
  limit: number;
}) {
  const { scope, by, viewerId, limit } = opts;

  // Friends scope: me plus my accepted friends. Placeholders (admin test
  // players who never signed in) never appear.
  const friendsFilter =
    scope === "friends" && viewerId
      ? Prisma.sql`AND (u.id = ${viewerId}::uuid OR u.id IN (
          SELECT CASE WHEN f.requester_id = ${viewerId}::uuid THEN f.addressee_id ELSE f.requester_id END
          FROM friendships f
          WHERE f.status = 'accepted' AND (f.requester_id = ${viewerId}::uuid OR f.addressee_id = ${viewerId}::uuid)))`
      : Prisma.empty;

  const rows = await prisma.$queryRaw<Row[]>`
    WITH totals AS (
      SELECT u.id AS user_id, u.xuid, u.gamertag, u.gamerpic_url,
             ${valueSql(by)} AS value,
             ${valueSql("points")} AS points,
             ${valueSql("wins")} AS wins
      FROM users u
      WHERE NOT u.is_placeholder ${friendsFilter}
    ),
    ranked AS (
      SELECT *, RANK() OVER (ORDER BY value DESC) AS rank,
             ROW_NUMBER() OVER (ORDER BY value DESC, points DESC, wins DESC, lower(gamertag)) AS position
      FROM totals
    )
    SELECT rank, user_id, xuid, gamertag, gamerpic_url, value, points, wins FROM ranked
    WHERE position <= ${limit} OR user_id = ${viewerId ?? null}::uuid
    ORDER BY position`;

  // Postgres SUM/COUNT come back as BigInt; these totals fit easily in a Number.
  const entries = rows.map((r) => ({
    rank: Number(r.rank),
    userId: r.user_id,
    xuid: r.xuid,
    gamertag: r.gamertag,
    gamerpicUrl: r.gamerpic_url,
    value: Number(r.value),
    points: Number(r.points),
    wins: Number(r.wins),
  }));

  const strip = ({ userId: _, ...entry }: (typeof entries)[number]): LeaderboardEntry => entry;
  const me = entries.find((e) => e.userId === viewerId);
  return {
    by,
    entries: entries.slice(0, limit).map(strip),
    me: me ? strip(me) : null, // shown under the table when you're not in the top rows
    total: await countPlayers(friendsFilter),
  };
}

async function countPlayers(friendsFilter: Prisma.Sql) {
  const [{ count }] = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*) AS count FROM users u WHERE NOT u.is_placeholder ${friendsFilter}`;
  return Number(count);
}
