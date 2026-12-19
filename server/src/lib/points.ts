import type { Challenge, PointsReason, Prisma } from "../generated/prisma/client";
import prisma from "./prisma";

// A player's points: the balance is the sum of their ledger rows, so it can
// never drift from the history that explains it.
export async function getPoints(userId: string, historyLimit = 20) {
  const [balance, history] = await Promise.all([
    balanceOf(prisma, userId),
    prisma.pointsEntry.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: historyLimit,
      select: { id: true, amount: true, reason: true, description: true, createdAt: true },
    }),
  ]);
  return { balance, history };
}

type Db = Prisma.TransactionClient | typeof prisma;

async function balanceOf(db: Db, userId: string) {
  const sum = await db.pointsEntry.aggregate({ where: { userId }, _sum: { amount: true } });
  return sum._sum.amount ?? 0;
}

// ---------------------------------------------------------------------------
// Changing a balance. Every function here must run INSIDE a transaction (tx),
// together with whatever caused it (a claim, an accept, a forfeit), so the
// two are saved together or not at all.

export class NotEnoughPointsError extends Error {}

// Without this, two requests spending at the same moment could both see
// "500 available" and both spend it. pg_advisory_xact_lock is a Postgres
// lock on a number we choose (here: one per player). A second transaction
// asking for the same lock waits until the first commits, then sees the
// updated balance. It's released automatically when the transaction ends.
async function lockPoints(tx: Prisma.TransactionClient, userId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`points:${userId}`}))`;
}

type Change = { reason: PointsReason; description: string; challengeId?: string };

export async function addPoints(tx: Prisma.TransactionClient, userId: string, amount: number, change: Change) {
  await lockPoints(tx, userId);
  await tx.pointsEntry.create({ data: { userId, amount, ...change } });
}

// Take points away; refuses (and so rolls back the whole transaction) if
// the player doesn't have enough.
export async function spendPoints(tx: Prisma.TransactionClient, userId: string, amount: number, change: Change) {
  await lockPoints(tx, userId);
  const balance = await balanceOf(tx, userId);
  if (balance < amount) {
    throw new NotEnoughPointsError(
      `That needs ${amount.toLocaleString()} points, but only ${balance.toLocaleString()} are available.`,
    );
  }
  await tx.pointsEntry.create({ data: { userId, amount: -amount, ...change } });
}

// ---------------------------------------------------------------------------
// 1v1 stakes. Each player's stake is held (spent) when they join the
// challenge, and comes back as a payout or refund when it ends.

type StakedChallenge = Pick<Challenge, "id" | "challengerId" | "opponentId" | "betPoints">;

async function gamertags(tx: Prisma.TransactionClient, c: StakedChallenge) {
  const users = await tx.user.findMany({ where: { id: { in: [c.challengerId, c.opponentId] } } });
  const name = (id: string) => users.find((u) => u.id === id)?.gamertag ?? "?";
  return { challenger: name(c.challengerId), opponent: name(c.opponentId) };
}

// Hold one player's stake (on create for the challenger, on accept for the opponent).
export async function holdStake(tx: Prisma.TransactionClient, c: StakedChallenge, userId: string) {
  if (!c.betPoints) return;
  const names = await gamertags(tx, c);
  const other = userId === c.challengerId ? names.opponent : names.challenger;
  await spendPoints(tx, userId, c.betPoints, { reason: "bet_hold", description: `Stake held: 1v1 vs ${other}`, challengeId: c.id });
}

// The winner takes both stakes.
export async function payOutStakes(tx: Prisma.TransactionClient, c: StakedChallenge, winnerId: string) {
  if (!c.betPoints) return;
  const names = await gamertags(tx, c);
  const other = winnerId === c.challengerId ? names.opponent : names.challenger;
  await addPoints(tx, winnerId, c.betPoints * 2, {
    reason: "bet_payout",
    description: `Won 1v1 vs ${other}`,
    challengeId: c.id,
  });
}

// Give stakes back: to the challenger only (declined/cancelled, the opponent
// never put any up), or to both (draw/expired).
export async function refundStakes(tx: Prisma.TransactionClient, c: StakedChallenge, who: "challenger" | "both") {
  if (!c.betPoints) return;
  const names = await gamertags(tx, c);
  const refund = (userId: string, other: string) =>
    addPoints(tx, userId, c.betPoints!, { reason: "bet_refund", description: `Stake returned: 1v1 vs ${other}`, challengeId: c.id });
  await refund(c.challengerId, names.opponent);
  if (who === "both") await refund(c.opponentId, names.challenger);
}

// ---------------------------------------------------------------------------
// Admin gifts (testing, prizes).

export async function grantPoints(userId: string, amount: number, note: string) {
  await prisma.$transaction((tx) => addPoints(tx, userId, amount, { reason: "admin_grant", description: note }));
}
