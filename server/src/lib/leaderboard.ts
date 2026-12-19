import { Prisma } from "../generated/prisma/client";
import prisma from "./prisma";

export type LeaderboardScope = "everyone" | "friends";

export type LeaderboardEntry = {
  rank: number;
  xuid: string; // the page links to /players/:xuid; internal user ids stay private
  gamertag: string;
  gamerpicUrl: string | null;
  points: number;
  wins: number; // 1v1 challenges won
};

type Row = { rank: bigint; user_id: string; xuid: string; gamertag: string; gamerpic_url: string | null; points: bigint; wins: bigint };

// Ranks players by their points balance (the sum of their points history).
//
// One SQL query does it all. RANK() is a window function: it numbers rows in
// points order without collapsing them, and gives ties the same number
// (1, 2, 2, 4). We rank everyone first, then keep the top `limit` rows plus the
// viewer's own row, so "you're #37" works even when you're not on the board.
export async function getLeaderboard(opts: { scope: LeaderboardScope; viewerId?: string; limit: number }) {
  const { scope, viewerId, limit } = opts;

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
             COALESCE((SELECT SUM(p.amount) FROM points_entries p WHERE p.user_id = u.id), 0) AS points,
             (SELECT COUNT(*) FROM challenges c WHERE c.winner_id = u.id) AS wins
      FROM users u
      WHERE NOT u.is_placeholder ${friendsFilter}
    ),
    ranked AS (
      SELECT *, RANK() OVER (ORDER BY points DESC) AS rank,
             ROW_NUMBER() OVER (ORDER BY points DESC, wins DESC, lower(gamertag)) AS position
      FROM totals
    )
    SELECT rank, user_id, xuid, gamertag, gamerpic_url, points, wins FROM ranked
    WHERE position <= ${limit} OR user_id = ${viewerId ?? null}::uuid
    ORDER BY position`;

  // Postgres SUM/COUNT come back as BigInt; point totals fit easily in a Number.
  const entries = rows.map((r) => ({
    rank: Number(r.rank),
    userId: r.user_id,
    xuid: r.xuid,
    gamertag: r.gamertag,
    gamerpicUrl: r.gamerpic_url,
    points: Number(r.points),
    wins: Number(r.wins),
  }));

  const strip = ({ userId: _, ...entry }: (typeof entries)[number]): LeaderboardEntry => entry;
  const me = entries.find((e) => e.userId === viewerId);
  return {
    entries: entries.slice(0, limit).map(strip),
    me: me ? strip(me) : null, // shown under the table when you're not in the top rows
    total: await countPlayers(scope, friendsFilter),
  };
}

async function countPlayers(scope: LeaderboardScope, friendsFilter: Prisma.Sql) {
  const [{ count }] = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*) AS count FROM users u WHERE NOT u.is_placeholder ${friendsFilter}`;
  return Number(count);
}
