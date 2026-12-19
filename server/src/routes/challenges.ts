import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getChallengeProgress } from "../lib/challenge-progress";
import { settleChallenge } from "../lib/challenge-settlement";
import { validateChallengeTerms } from "../lib/challenge-terms";
import { getChallengeFor, listChallengesFor } from "../lib/challenges";
import { areFriends } from "../lib/friends";
import { notify } from "../lib/notifications";
import { holdStake, NotEnoughPointsError, payOutStakes, refundStakes } from "../lib/points";
import prisma from "../lib/prisma";
import { currentUser, requireUser } from "../lib/session";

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
  res.json({ challenge: found.item, progress });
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
    // Create the challenge and hold my stake together: if I can't cover the
    // stake, the challenge isn't created either.
    const challenge = await prisma.$transaction(async (tx) => {
      const c = await tx.challenge.create({
        data: { ...result.terms, challengerId: me.id, opponentId: opponentId.data },
      });
      await holdStake(tx, c, me.id);
      return c;
    });
    res.status(201).json({ id: challenge.id });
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

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function respond(req: Request, res: Response, change: (tx: Tx, meId: string, id: string) => Promise<number>) {
  const id = z.uuid().safeParse(req.params.id);
  try {
    const count = id.success ? await prisma.$transaction((tx) => change(tx, currentUser(req).id, id.data)) : 0;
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
  respond(req, res, async (tx, meId, id) => {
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
    if (count) await holdStake(tx, c, meId);
    return count;
  }),
);

// POST /api/challenges/:id/decline — opponent turns it down.
router.post("/:id/decline", (req, res) =>
  respond(req, res, async (tx, meId, id) => {
    const { count } = await tx.challenge.updateMany({
      where: { id, opponentId: meId, status: "pending" },
      data: { status: "declined", completedAt: new Date() },
    });
    if (count) await refundStakes(tx, (await tx.challenge.findUnique({ where: { id } }))!, "challenger");
    return count;
  }),
);

// POST /api/challenges/:id/cancel — challenger takes it back before it's accepted.
router.post("/:id/cancel", (req, res) =>
  respond(req, res, async (tx, meId, id) => {
    const { count } = await tx.challenge.updateMany({
      where: { id, challengerId: meId, status: "pending" },
      data: { status: "cancelled", completedAt: new Date() },
    });
    if (count) await refundStakes(tx, (await tx.challenge.findUnique({ where: { id } }))!, "challenger");
    return count;
  }),
);

// POST /api/challenges/:id/forfeit — either player concedes; the other wins.
router.post("/:id/forfeit", (req, res) =>
  respond(req, res, async (tx, meId, id) => {
    const c = await tx.challenge.findFirst({ where: { id, OR: [{ challengerId: meId }, { opponentId: meId }] } });
    if (!c) return 0;
    const winnerId = c.challengerId === meId ? c.opponentId : c.challengerId;
    const { count } = await tx.challenge.updateMany({
      where: { id, status: "active" },
      data: { status: "completed", completedAt: new Date(), forfeitedById: meId, winnerId },
    });
    if (count) {
      await payOutStakes(tx, c, winnerId);
      const quitter = await tx.user.findUniqueOrThrow({ where: { id: meId } });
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
  }),
);

export default router;
