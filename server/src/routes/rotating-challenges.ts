import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { ClaimError, claimRotatingChallenge, getRotatingChallengesFor } from "../lib/rotating-challenges";
import { currentUser, requireUser } from "../lib/session";

const router = Router();
router.use(requireUser);

// GET /api/rotating-challenges — today's and this week's sets, with my progress.
router.get("/", async (req: Request, res: Response) => {
  res.json(await getRotatingChallengesFor(currentUser(req)));
});

// POST /api/rotating-challenges/:id/claim — collect the points for a finished one.
router.post("/:id/claim", async (req: Request, res: Response) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: "Challenge not found." });
    return;
  }
  try {
    res.json(await claimRotatingChallenge(currentUser(req), id.data));
  } catch (error) {
    // ClaimError = a reason to show the player; anything else is a real failure.
    if (error instanceof ClaimError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
});

export default router;
