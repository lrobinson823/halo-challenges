import { Router, type Request, type Response } from "express";
import { listMedals } from "../lib/medals";

const router = Router();

// GET /api/medals — the whole catalog. Public: no personal data in it.
router.get("/", async (_req: Request, res: Response) => {
  res.json({ medals: await listMedals() });
});

export default router;
