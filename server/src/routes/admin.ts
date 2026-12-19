import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { syncCareerRanks } from "../lib/career-ranks";
import { validateChallengeTerms } from "../lib/challenge-terms";
import { findOrCreatePlayer, lookupGamertag } from "../lib/halo-players";
import { getServiceAccountIdentity } from "../lib/halo-service-account";
import { syncMedals } from "../lib/medals";
import prisma from "../lib/prisma";
import { currentUser, requireAdmin, requireUser } from "../lib/session";

const router = Router();
router.use(requireUser, requireAdmin);

// GET /api/admin — service account status and catalog counts.
router.get("/", async (_req: Request, res: Response) => {
  const [serviceAccount, medalCount, careerRankCount] = await Promise.all([
    getServiceAccountIdentity(),
    prisma.medal.count(),
    prisma.careerRank.count(),
  ]);
  // Only the gamertag and date: never the tokens themselves.
  res.json({
    serviceAccount: serviceAccount
      ? { gamertag: serviceAccount.gamertag, connectedAt: serviceAccount.connectedAt }
      : null,
    medalCount,
    careerRankCount,
  });
});

// POST /api/admin/sync — re-download Halo's catalogs. Safe to run anytime.
router.post("/sync", async (_req: Request, res: Response) => {
  try {
    const [medals, careerRanks] = await Promise.all([syncMedals(), syncCareerRanks()]);
    res.json({ medals, careerRanks });
  } catch (error) {
    console.error("Catalog sync failed", error);
    // A short message for the browser; the details stay in the server log.
    res.status(502).json({ error: error instanceof Error ? error.message.slice(0, 200) : "Sync failed" });
  }
});

// ---------------------------------------------------------------------------
// Test challenges: challenge ANY Xbox player by exact gamertag, without being
// friends. Admin-only, so the friends-only rule still applies to everyone else.

const Gamertag = z.string().trim().min(1).max(25);

// GET /api/admin/players/lookup?gamertag=... — does this exact gamertag exist?
router.get("/players/lookup", async (req: Request, res: Response) => {
  const gamertag = Gamertag.safeParse(req.query.gamertag);
  const player = gamertag.success ? await lookupGamertag(gamertag.data) : null;
  if (!player) {
    res.status(404).json({ error: "No Xbox player has that gamertag." });
    return;
  }
  res.json({ player });
});

// POST /api/admin/test-challenges — { gamertag, startAt?, ...challenge terms }
// The opponent may never have signed in, so they can't click Accept: a test
// challenge starts right away. startAt (optional, up to a year back) lets it
// count matches already played, to test progress with real data.
router.post("/test-challenges", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const extra = z
    .object({ gamertag: Gamertag, startAt: z.iso.datetime().nullable().optional() })
    .safeParse(req.body);
  if (!extra.success) {
    res.status(400).json({ error: "Enter a gamertag (and a valid start date, if any)." });
    return;
  }

  const startAt = extra.data.startAt ? new Date(extra.data.startAt) : new Date();
  const yearAgo = Date.now() - 365 * 24 * 60 * 60 * 1000;
  if (startAt.getTime() > Date.now() || startAt.getTime() < yearAgo) {
    res.status(400).json({ error: "The start date must be within the past year." });
    return;
  }

  const result = await validateChallengeTerms(req.body);
  if ("error" in result) {
    res.status(400).json({ error: result.error });
    return;
  }

  const found = await lookupGamertag(extra.data.gamertag);
  if (!found) {
    res.status(404).json({ error: "No Xbox player has that gamertag." });
    return;
  }
  if (found.xuid === me.xuid) {
    res.status(400).json({ error: "You can't challenge yourself." });
    return;
  }

  const opponent = await findOrCreatePlayer(found);
  const deadline = new Date(startAt.getTime() + result.terms.durationDays * 24 * 60 * 60 * 1000);
  const challenge = await prisma.challenge.create({
    data: {
      ...result.terms,
      // No points stakes on test challenges: the opponent never accepts, so
      // their stake could never be held.
      betPoints: null,
      challengerId: me.id,
      opponentId: opponent.id,
      status: "active",
      acceptedAt: startAt,
      deadline,
    },
  });
  res.status(201).json({ id: challenge.id });
});

export default router;
