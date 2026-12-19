import { formatPoints } from "../../../shared/challenge-rules";
import { getChallengeProgress } from "./challenge-progress";
import { getChallengeFor } from "./challenges";
import { notify, type NewNotification } from "./notifications";
import { payOutStakes, refundStakes } from "./points";
import prisma from "./prisma";
import { checkAchievementsInBackground } from "./achievements";

// Deciding challenges: as soon as there's a winner, not at the deadline.
//
// Why wait SETTLE_DELAY after the deciding match: Halo publishes a match a
// few minutes after it ends. If we crowned you the moment your winning match
// appeared, your friend might have finished first in a match Halo hasn't
// shown us yet. So a result only counts once the deciding match is old
// enough that anything earlier must already be visible, and only right after
// a fresh read of both players' history.
const SETTLE_DELAY_MS = 10 * 60 * 1000;

type Outcome = { kind: "win"; winnerId: string } | { kind: "draw" } | { kind: "expired" };

// Look at one active challenge and finish it if the result is known.
// Safe to call any time, from anywhere, as often as you like: the status
// change only happens once (see finish()).
export async function settleChallenge(challengeId: string) {
  const c = await prisma.challenge.findUnique({
    where: { id: challengeId },
    include: { challenger: true, opponent: true },
  });
  if (!c || c.status !== "active" || !c.deadline) return null;

  const progress = await getChallengeProgress(c, c);
  // Never decide on stale data: if Halo couldn't be reached, try again later.
  if (!progress || progress.syncError) return null;

  const settled = (d: Date | null) => d !== null && d.getTime() <= Date.now() - SETTLE_DELAY_MS;
  const me = progress.challenger;
  const them = progress.opponent;
  let outcome: Outcome | null = null;

  if (c.format === "most_over_matches") {
    // Decided once both players have played their N matches.
    const lastDone = me.reachedAt && them.reachedAt ? new Date(Math.max(+me.reachedAt, +them.reachedAt)) : null;
    if (settled(lastDone)) outcome = progress.leaderId ? { kind: "win", winnerId: progress.leaderId } : { kind: "draw" };
  } else if (progress.leaderId) {
    // First to the target: settled once the winner's deciding match is old enough.
    const winnerReached = progress.leaderId === c.challengerId ? me.reachedAt : them.reachedAt;
    if (settled(winnerReached)) outcome = { kind: "win", winnerId: progress.leaderId };
  } else if (me.reachedAt && them.reachedAt && settled(me.reachedAt)) {
    // Both hit the target at the same moment with the same number: a draw.
    outcome = { kind: "draw" };
  }

  // Nobody won in time. (Same delay, so a match that ended just before the
  // deadline still gets its chance to show up.)
  if (!outcome && c.deadline.getTime() <= Date.now() - SETTLE_DELAY_MS) outcome = { kind: "expired" };

  return outcome ? finish(c.id, outcome) : null;
}

// Record the result, move the stakes and notify both players: all in one
// transaction. The updateMany only matches while the challenge is still
// active, so if two checks race, the second changes nothing (count = 0) and
// pays nothing out.
async function finish(challengeId: string, outcome: Outcome) {
  // The one-line description ("First to 25 kills ...") for the notifications.
  const found = await getChallengeFor((await prisma.challenge.findUniqueOrThrow({ where: { id: challengeId } })).challengerId, challengeId);
  if (!found) return null;
  const { item: c } = found;

  const result = await prisma.$transaction(async (tx) => {
    const { count } = await tx.challenge.updateMany({
      where: { id: challengeId, status: "active" },
      data:
        outcome.kind === "expired"
          ? { status: "expired", completedAt: new Date() }
          : { status: "completed", completedAt: new Date(), winnerId: outcome.kind === "win" ? outcome.winnerId : null },
    });
    if (count === 0) return null; // someone else already finished it

    const pot = c.betPoints ? ` ${formatPoints(c.betPoints * 2)} added to your points.` : "";
    const refunded = c.betPoints ? ` Your ${formatPoints(c.betPoints)} stake was returned.` : "";
    const players = [c.challenger, c.opponent];
    const other = (id: string) => players.find((p) => p.id !== id)!;
    let notes: NewNotification[];

    if (outcome.kind === "win") {
      await payOutStakes(tx, c, outcome.winnerId);
      const winner = players.find((p) => p.id === outcome.winnerId)!;
      const loser = other(winner.id);
      notes = [
        { userId: winner.id, type: "challenge_won", title: `You beat ${loser.gamertag}!`, body: `${c.description}.${pot}` },
        { userId: loser.id, type: "challenge_lost", title: `${winner.gamertag} won`, body: `${c.description}.` },
      ];
    } else if (outcome.kind === "draw") {
      await refundStakes(tx, c, "both");
      notes = players.map((p) => ({
        userId: p.id,
        type: "challenge_draw" as const,
        title: `Draw with ${other(p.id).gamertag}`,
        body: `${c.description}.${refunded}`,
      }));
    } else {
      await refundStakes(tx, c, "both");
      notes = players.map((p) => ({
        userId: p.id,
        type: "challenge_expired" as const,
        title: `Time's up vs ${other(p.id).gamertag}`,
        body: `Nobody won before the deadline: ${c.description}.${refunded}`,
      }));
    }

    await notify(tx, notes.map((n) => ({ ...n, challengeId })));
    return outcome;
  });
  // After it's saved: wins, streaks, pots… may have unlocked achievements.
  if (result) checkAchievementsInBackground(c.challengerId, c.opponentId);
  return result;
}

// Every active challenge, one at a time (Halo rate-limits bursts).
export async function settleActiveChallenges() {
  const active = await prisma.challenge.findMany({ where: { status: "active" }, select: { id: true } });
  let finished = 0;
  for (const { id } of active) {
    try {
      if (await settleChallenge(id)) finished++;
    } catch (error) {
      // One broken challenge mustn't stop the others.
      console.error(`Settling challenge ${id} failed:`, error);
    }
  }
  return { checked: active.length, finished };
}
