import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getActivityFor } from "../lib/activity";
import { currentUser, requireUser } from "../lib/session";

const router = Router();
router.use(requireUser);

const query = z.object({ limit: z.coerce.number().int().min(1).max(50).default(30) });

// GET /api/activity?limit=30: recent events for you and your friends.
router.get("/", async (req: Request, res: Response) => {
  const parsed = query.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid activity query." });
    return;
  }
  res.json({ items: await getActivityFor(currentUser(req).id, parsed.data.limit) });
});

export default router;
