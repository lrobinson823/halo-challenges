import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getChallengeProgress } from "../lib/challenge-progress";
import { settleChallenge } from "../lib/challenge-settlement";
import { validateChallengeTerms } from "../lib/challenge-terms";
import type { Challenge, User } from "../generated/prisma/client";
import { describeRow, getChallengeFor, listChallengesFor } from "../lib/challenges";
import { areFriends } from "../lib/friends";
import { getRivalry } from "../lib/rivalry";
import { notify } from "../lib/notifications";
import { holdStake, NotEnoughPointsError, payOutStakes, refundStakes } from "../lib/points";
import prisma from "../lib/prisma";
import { currentUser, requireUser } from "../lib/session";
import { checkAchievementsInBackground } from "../lib/achievements";

const router = Router();
router.use(requireUser);

// GET /api/challenges — every challenge I'm part of.
router.get("/", async (req: Request, res: Response) => {
  res.json({ challenges: await listChallengesFor(currentUser(req).id) });
});

// GET /api/challenges/:id — one challenge, plus live progress once it's started.
router.get("/:id", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const id = z.uuid().safeParse(req.params.id);
  let found = id.success ? await getChallengeFor(me.id, id.data) : null;
  if (!found) {
    res.status(404).json({ error: "Challenge not found." });
    return;
  }
  // One of its players is looking: if it has a result now, finish it first,
  // so the page shows the final state instead of waiting for the background job.
  if (found.row.status === "active") {
    const settled = await settleChallenge(found.row.id).catch((error) => console.error("Settle on view failed:", error));
    if (settled) found = (await getChallengeFor(me.id, found.row.id))!;
  }
  // Reading matches from Halo can take a few seconds the first time.
  const progress = found.row.status === "pending" ? null : await getChallengeProgress(found.row, found.row);
  const otherId = found.row.challengerId === me.id ? found.row.opponentId : found.row.challengerId;
  const { wins, losses, draws, played } = await getRivalry(me.id, otherId);
  res.json({ challenge: found.item, progress, series: { wins, losses, draws, played } });
});

// POST /api/challenges — challenge a friend. Re-checks everything the form
// checked: anyone can send this request directly, without our form.
router.post("/", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const opponentId = z.uuid().safeParse(req.body?.opponentId);
  if (!opponentId.success || !(await areFriends(me.id, opponentId.data))) {
    res.status(400).json({ error: "You can only challenge your friends." });
    return;
  }
  const result = await validateChallengeTerms(req.body);
  if ("error" in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  try {
    const challenge = await prisma.$transaction((tx) => createChallenge(tx, me, opponentId.data, result.terms));
    res.status(201).json({ id: challenge.id });
  } catch (error) {
    if (error instanceof NotEnoughPointsError) {
      res.status(400).json({ error: error.message });
      return;
    }
    throw error;
  }
});

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

type Terms = Extract<Awaited<ReturnType<typeof validateChallengeTerms>>, { terms: unknown }>["terms"];

// Create a challenge, hold my stake and tell the opponent, all in one
// transaction: if I can't cover the stake, nothing is created or sent.
async function createChallenge(tx: Tx, me: User, opponentId: string, terms: Terms, rematchOfId?: string) {
  const c = await tx.challenge.create({ data: { ...terms, challengerId: me.id, opponentId, rematchOfId } });
  await holdStake(tx, c, me.id);
  await notify(tx, [
    {
      userId: c.opponentId,
      type: "challenge_received",
      title: rematchOfId ? `${me.gamertag} wants a rematch` : `${me.gamertag} challenged you`,
      body: `${await describeRow(tx, c)}.${stakeNote(c)}`,
      challengeId: c.id,
    },
  ]);
  return c;
}

// POST /api/challenges/:id/rematch — same terms, same two players, after a
// challenge is over. Whoever asks becomes the challenger; the other player
// accepts or declines as usual. Asking twice returns the pending rematch
// instead of sending another.
router.post("/:id/rematch", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const id = z.uuid().safeParse(req.params.id);
  const original = id.success
    ? await prisma.challenge.findFirst({
        where: { id: id.data, status: { in: ["completed", "expired"] }, OR: [{ challengerId: me.id }, { opponentId: me.id }] },
      })
    : null;
  if (!original) {
    res.status(404).json({ error: "Only finished challenges can be rematched." });
    return;
  }
  const otherId = original.challengerId === me.id ? original.opponentId : original.challengerId;
  if (!(await areFriends(me.id, otherId))) {
    res.status(400).json({ error: "You can only rematch your friends." });
    return;
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      // A lock per original challenge: two clicks at once take turns here,
      // so the second one sees the first one's rematch.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"rematch:" + original.id}))`;
      const pending = await tx.challenge.findFirst({ where: { rematchOfId: original.id, status: "pending" } });
      if (pending) return { id: pending.id, created: false };
      const { format, metricKind, metricKey, target, matchCount, playlist, durationDays, betAmount, betPoints } = original;
      const terms = { format, metricKind, metricKey, target, matchCount, playlist, durationDays, betAmount, betPoints };
      return { id: (await createChallenge(tx, me, otherId, terms, original.id)).id, created: true };
    });
    res.status(result.created ? 201 : 200).json(result);
  } catch (error) {
    if (error instanceof NotEnoughPointsError) {
      res.status(400).json({ error: error.message });
      return;
    }
    throw error;
  }
});

// ---------------------------------------------------------------------------
// Responding to a challenge. Each change is ONE updateMany whose `where` holds
// every rule: which challenge, who may do this, and which status it must be
// in. If any rule fails, zero rows change (and we answer 404). Checking first
// and updating second would leave a gap where two clicks could both pass.
//
// Each runs in a transaction with its points change (hold, refund, payout),
// and the points only move if the status change happened (count = 1). So a
// double click can't pay out or refund twice.

// " 300 pts staked · $20 side bet" for the challenge-received notification.
function stakeNote(c: Challenge) {
  const parts = [
    c.betPoints ? `${c.betPoints.toLocaleString()} pts staked` : null,
    c.betAmount ? `$${c.betAmount} side bet` : null,
  ].filter(Boolean);
  return parts.length ? ` ${parts.join(" · ")}.` : "";
}


async function respond(req: Request, res: Response, change: (tx: Tx, me: User, id: string) => Promise<number>) {
  const id = z.uuid().safeParse(req.params.id);
  try {
    const count = id.success ? await prisma.$transaction((tx) => change(tx, currentUser(req), id.data)) : 0;
    res.status(count ? 204 : 404).end();
  } catch (error) {
    if (error instanceof NotEnoughPointsError) {
      res.status(400).json({ error: error.message });
      return;
    }
    throw error;
  }
}

// POST /api/challenges/:id/accept — opponent accepts; the clock starts now.
router.post("/:id/accept", (req, res) =>
  respond(req, res, async (tx, me, id) => {
    const meId = me.id;
    const c = await tx.challenge.findFirst({ where: { id, opponentId: meId } });
    if (!c) return 0;
    const acceptedAt = new Date();
    const deadline = new Date(acceptedAt.getTime() + c.durationDays * 24 * 60 * 60 * 1000);
    const { count } = await tx.challenge.updateMany({
      where: { id, opponentId: meId, status: "pending" },
      data: { status: "active", acceptedAt, deadline },
    });
    // Can't cover the stake? This throws, the transaction rolls back, and
    // the challenge stays pending.
    if (count) {
      await holdStake(tx, c, meId);
      await notify(tx, [
        {
          userId: c.challengerId,
          type: "challenge_accepted",
          title: `${me.gamertag} accepted your challenge`,
          body: `It's on: ${await describeRow(tx, c)}. Matches count from now.`,
          challengeId: id,
        },
      ]);
    }
    return count;
  }),
);

// POST /api/challenges/:id/decline — opponent turns it down.
router.post("/:id/decline", (req, res) =>
  respond(req, res, async (tx, me, id) => {
    const { count } = await tx.challenge.updateMany({
      where: { id, opponentId: me.id, status: "pending" },
      data: { status: "declined", completedAt: new Date() },
    });
    if (count) {
      const c = (await tx.challenge.findUnique({ where: { id } }))!;
      await refundStakes(tx, c, "challenger");
      await notify(tx, [
        {
          userId: c.challengerId,
          type: "challenge_declined",
          title: `${me.gamertag} declined your challenge`,
          body: `${await describeRow(tx, c)}.${c.betPoints ? ` Your ${c.betPoints.toLocaleString()} pts stake was returned.` : ""}`,
          challengeId: id,
        },
      ]);
    }
    return count;
  }),
);

// POST /api/challenges/:id/cancel — challenger takes it back before it's accepted.
router.post("/:id/cancel", (req, res) =>
  respond(req, res, async (tx, me, id) => {
    const { count } = await tx.challenge.updateMany({
      where: { id, challengerId: me.id, status: "pending" },
      data: { status: "cancelled", completedAt: new Date() },
    });
    if (count) {
      const c = (await tx.challenge.findUnique({ where: { id } }))!;
      await refundStakes(tx, c, "challenger");
      await notify(tx, [
        {
          userId: c.opponentId,
          type: "challenge_cancelled",
          title: `${me.gamertag} cancelled their challenge`,
          body: `${await describeRow(tx, c)}. No need to respond.`,
          challengeId: id,
        },
      ]);
    }
    return count;
  }),
);

// POST /api/challenges/:id/forfeit — either player concedes; the other wins.
router.post("/:id/forfeit", async (req, res) => {
  await respond(req, res, async (tx, me, id) => {
    const meId = me.id;
    const c = await tx.challenge.findFirst({ where: { id, OR: [{ challengerId: meId }, { opponentId: meId }] } });
    if (!c) return 0;
    const winnerId = c.challengerId === meId ? c.opponentId : c.challengerId;
    const { count } = await tx.challenge.updateMany({
      where: { id, status: "active" },
      data: { status: "completed", completedAt: new Date(), forfeitedById: meId, winnerId },
    });
    if (count) {
      await payOutStakes(tx, c, winnerId);
      const quitter = me;
      const pot = c.betPoints ? ` ${(c.betPoints * 2).toLocaleString()} pts added to your points.` : "";
      await notify(tx, [
        {
          userId: winnerId,
          type: "challenge_forfeited",
          title: `${quitter.gamertag} forfeited: you win!`,
          body: `They gave up the challenge.${pot}`,
          challengeId: id,
        },
      ]);
    }
    return count;
  });
  // Recheck both players' achievements once the result is saved.
  const id = z.uuid().safeParse(req.params.id);
  if (res.statusCode === 204 && id.success) {
    const c = await prisma.challenge.findUnique({ where: { id: id.data } });
    if (c) checkAchievementsInBackground(c.challengerId, c.opponentId);
  }
});

// ---------------------------------------------------------------------------
// Settling a cash side bet. The app never moves money: these only record
// what the players say happened, so friends can see who settles up.

// The decided challenge with a side bet, if `me` played in it.
async function decidedBet(tx: Tx, id: string, meId: string) {
  const c = await tx.challenge.findFirst({
    where: {
      id,
      status: "completed",
      winnerId: { not: null },
      betAmount: { not: null },
      OR: [{ challengerId: meId }, { opponentId: meId }],
    },
  });
  if (!c || !c.winnerId || !c.betAmount) return null;
  const loserId = c.winnerId === c.challengerId ? c.opponentId : c.challengerId;
  return { c, winnerId: c.winnerId, loserId, bet: `$${c.betAmount.toLocaleString()}` };
}

// POST /api/challenges/:id/bet/paid: the loser says they paid.
router.post("/:id/bet/paid", (req, res) =>
  respond(req, res, async (tx, me, id) => {
    const d = await decidedBet(tx, id, me.id);
    if (!d || d.loserId !== me.id) return 0;
    const { count } = await tx.challenge.updateMany({ where: { id, betPaidAt: null }, data: { betPaidAt: new Date() } });
    if (count) {
      await notify(tx, [
        {
          userId: d.winnerId,
          type: "bet_paid",
          title: `${me.gamertag} says they paid you ${d.bet}`,
          body: "Got it? Confirm it on the challenge.",
          challengeId: id,
        },
      ]);
    }
    return 1; // already marked: nothing to change, still fine
  }),
);

// POST /api/challenges/:id/bet/confirm: the winner confirms they got paid.
// Works even if the loser never marked it: confirming counts as paid.
router.post("/:id/bet/confirm", (req, res) =>
  respond(req, res, async (tx, me, id) => {
    const d = await decidedBet(tx, id, me.id);
    if (!d || d.winnerId !== me.id) return 0;
    const now = new Date();
    const { count } = await tx.challenge.updateMany({
      where: { id, betConfirmedAt: null },
      data: { betConfirmedAt: now, betPaidAt: d.c.betPaidAt ?? now },
    });
    if (count) {
      await notify(tx, [
        {
          userId: d.loserId,
          type: "bet_confirmed",
          title: `${me.gamertag} confirmed your ${d.bet} payment`,
          body: "All square. Rematch?",
          challengeId: id,
        },
      ]);
    }
    return 1;
  }),
);

export default router;
