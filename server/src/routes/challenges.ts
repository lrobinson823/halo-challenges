import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getChallengeProgress } from "../lib/challenge-progress";
import { validateChallengeTerms } from "../lib/challenge-terms";
import { getChallengeFor, listChallengesFor } from "../lib/challenges";
import { areFriends } from "../lib/friends";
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
  const found = id.success ? await getChallengeFor(me.id, id.data) : null;
  if (!found) {
    res.status(404).json({ error: "Challenge not found." });
    return;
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
  const challenge = await prisma.challenge.create({
    data: { ...result.terms, challengerId: me.id, opponentId: opponentId.data },
  });
  res.status(201).json({ id: challenge.id });
});

// ---------------------------------------------------------------------------
// Responding to a challenge. Each change is ONE updateMany whose `where` holds
// every rule: which challenge, who may do this, and which status it must be
// in. If any rule fails, zero rows change (and we answer 404). Checking first
// and updating second would leave a gap where two clicks could both pass.

async function respond(req: Request, res: Response, change: (meId: string, id: string) => Promise<number>) {
  const id = z.uuid().safeParse(req.params.id);
  const count = id.success ? await change(currentUser(req).id, id.data) : 0;
  res.status(count ? 204 : 404).end();
}

// POST /api/challenges/:id/accept — opponent accepts; the clock starts now.
router.post("/:id/accept", (req, res) =>
  respond(req, res, async (meId, id) => {
    const c = await prisma.challenge.findFirst({ where: { id, opponentId: meId } });
    if (!c) return 0;
    const acceptedAt = new Date();
    const deadline = new Date(acceptedAt.getTime() + c.durationDays * 24 * 60 * 60 * 1000);
    const { count } = await prisma.challenge.updateMany({
      where: { id, opponentId: meId, status: "pending" },
      data: { status: "active", acceptedAt, deadline },
    });
    return count;
  }),
);

// POST /api/challenges/:id/decline — opponent turns it down.
router.post("/:id/decline", (req, res) =>
  respond(req, res, async (meId, id) => {
    const { count } = await prisma.challenge.updateMany({
      where: { id, opponentId: meId, status: "pending" },
      data: { status: "declined", completedAt: new Date() },
    });
    return count;
  }),
);

// POST /api/challenges/:id/cancel — challenger takes it back before it's accepted.
router.post("/:id/cancel", (req, res) =>
  respond(req, res, async (meId, id) => {
    const { count } = await prisma.challenge.updateMany({
      where: { id, challengerId: meId, status: "pending" },
      data: { status: "cancelled", completedAt: new Date() },
    });
    return count;
  }),
);

// POST /api/challenges/:id/forfeit — either player concedes; the other wins.
router.post("/:id/forfeit", (req, res) =>
  respond(req, res, async (meId, id) => {
    const c = await prisma.challenge.findFirst({ where: { id, OR: [{ challengerId: meId }, { opponentId: meId }] } });
    if (!c) return 0;
    const { count } = await prisma.challenge.updateMany({
      where: { id, status: "active" },
      data: {
        status: "completed",
        completedAt: new Date(),
        forfeitedById: meId,
        winnerId: c.challengerId === meId ? c.opponentId : c.challengerId,
      },
    });
    return count;
  }),
);

export default router;
