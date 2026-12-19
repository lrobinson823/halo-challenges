import { Router, type Request, type Response } from "express";
import { getPoints } from "../lib/points";
import { currentUser, requireUser } from "../lib/session";

const router = Router();
router.use(requireUser);

// GET /api/points — my balance and recent history.
router.get("/", async (req: Request, res: Response) => {
  res.json(await getPoints(currentUser(req).id));
});

export default router;
