import { describeChallenge, isStatKey, STATS } from "../../../shared/challenge-rules";
import type { Prisma } from "../generated/prisma/client";
import { toPublicMedal } from "./medals";
import { getPlayerRanks } from "./player-ranks";
import prisma from "./prisma";

const player = { select: { id: true, xuid: true, gamertag: true, gamerpicUrl: true } } as const;

// A user can only ever see challenges they're part of.
const involving = (userId: string): Prisma.ChallengeWhereInput => ({
  OR: [{ challengerId: userId }, { opponentId: userId }],
});

// Challenges for the list page, newest first, ready to show.
export async function listChallengesFor(userId: string) {
  const rows = await prisma.challenge.findMany({
    where: involving(userId),
    include: { challenger: player, opponent: player },
    orderBy: { createdAt: "desc" },
  });
  return present(rows, userId);
}

// One challenge, or null if it doesn't exist *or* the user isn't in it
// (so nobody can peek at other people's challenges by guessing ids).
export async function getChallengeFor(userId: string, challengeId: string) {
  const row = await prisma.challenge.findFirst({
    where: { id: challengeId, ...involving(userId) },
    include: { challenger: player, opponent: player },
  });
  if (!row) return null;
  const [item] = await present([row], userId);
  return { item, row };
}

type Row = Prisma.ChallengeGetPayload<{ include: { challenger: typeof player; opponent: typeof player } }>;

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
    return {
      ...r,
      challenger: { ...r.challenger, ranks: ranks.get(r.challengerId) ?? null },
      opponent: { ...r.opponent, ranks: ranks.get(r.opponentId) ?? null },
      medal,
      description: describeChallenge(r, metricName),
      iAmChallenger: r.challengerId === userId,
    };
  });
}
