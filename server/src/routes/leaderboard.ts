import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getLeaderboard, LEADERBOARD_KINDS } from "../lib/leaderboard";

const router = Router();

const query = z.object({
  scope: z.enum(["everyone", "friends"]).default("everyone"),
  by: z.enum(LEADERBOARD_KINDS).default("points"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// GET /api/leaderboard?scope=everyone|friends&by=points|score|wins|month&limit=50
// Public for "everyone", so the landing page can show it to visitors.
// Only gamertags and points are shown: both already public on the site.
// "friends" needs you to be signed in.
router.get("/", async (req: Request, res: Response) => {
  const parsed = query.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid leaderboard query." });
    return;
  }
  const { scope, by, limit } = parsed.data;
  if (scope === "friends" && !req.user) {
    res.status(401).json({ error: "Sign in to see your friends' leaderboard." });
    return;
  }
  res.json(await getLeaderboard({ scope, by, limit, viewerId: req.user?.id }));
});

export default router;
