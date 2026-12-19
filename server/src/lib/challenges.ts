import { describeChallenge, isStatKey, STATS } from "../../../shared/challenge-rules";
import type { Prisma } from "../generated/prisma/client";
import { toPublicMedal } from "./medals";
import { getPlayerRanks } from "./player-ranks";
import prisma from "./prisma";

const player = { select: { id: true, xuid: true, gamertag: true, gamerpicUrl: true } } as const;
// The newest rematch made from a challenge, if any.
const latestRematch = { select: { id: true, status: true }, orderBy: { createdAt: "desc" }, take: 1 } as const;
const include = { challenger: player, opponent: player, rematches: latestRematch } as const;

// A user can only ever see challenges they're part of.
const involving = (userId: string): Prisma.ChallengeWhereInput => ({
  OR: [{ challengerId: userId }, { opponentId: userId }],
});

// Challenges for the list page, newest first, ready to show.
export async function listChallengesFor(userId: string) {
  const rows = await prisma.challenge.findMany({
    where: involving(userId),
    include,
    orderBy: { createdAt: "desc" },
  });
  return present(rows, userId);
}

// One challenge, or null if it doesn't exist *or* the user isn't in it
// (so nobody can peek at other people's challenges by guessing ids).
export async function getChallengeFor(userId: string, challengeId: string) {
  const row = await prisma.challenge.findFirst({
    where: { id: challengeId, ...involving(userId) },
    include,
  });
  if (!row) return null;
  const [item] = await present([row], userId);
  return { item, row };
}

// The one-line description ("First to 25 kills within 7 days") of a raw
// challenge row, for notifications. Works inside a transaction.
export async function describeRow(
  db: Prisma.TransactionClient,
  c: Prisma.ChallengeGetPayload<object>, // a plain challenge row
) {
  const metricName =
    c.metricKind === "medal"
      ? ((await db.medal.findUnique({ where: { nameId: BigInt(c.metricKey) } }))?.name ?? "Unknown medal")
      : isStatKey(c.metricKey)
        ? STATS[c.metricKey].label
        : "Unknown stat";
  return describeChallenge(c, metricName);
}

type Row = Prisma.ChallengeGetPayload<{ include: typeof include }>;

// Add what the page needs: medal details, a description, both players' ranks.
async function present(rows: Row[], userId: string) {
  // One query for all medals and one rank lookup for all players (not one per challenge).
  const medalIds = rows.filter((r) => r.metricKind === "medal").map((r) => BigInt(r.metricKey));
  const medals = medalIds.length ? await prisma.medal.findMany({ where: { nameId: { in: medalIds } } }) : [];
  const medalById = new Map(medals.map((m) => [String(m.nameId), toPublicMedal(m)]));
  const ranks = await getPlayerRanks(rows.flatMap((r) => [r.challengerId, r.opponentId]));

  return rows.map((r) => {
    const medal = r.metricKind === "medal" ? (medalById.get(r.metricKey) ?? null) : null;
    const metricName =
      r.metricKind === "medal"
        ? (medal?.name ?? "Unknown medal")
        : isStatKey(r.metricKey)
          ? STATS[r.metricKey].label
          : "Unknown stat";
    const { rematches, ...rest } = r;
    return {
      ...rest,
      rematch: rematches[0] ?? null, // { id, status } of the newest rematch
      challenger: { ...rest.challenger, ranks: ranks.get(r.challengerId) ?? null },
      opponent: { ...r.opponent, ranks: ranks.get(r.opponentId) ?? null },
      medal,
      description: describeChallenge(r, metricName),
      iAmChallenger: r.challengerId === userId,
    };
  });
}
