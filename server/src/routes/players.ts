import { Router, type Request, type Response } from "express";
import { getPlayerRanks } from "../lib/player-ranks";
import prisma from "../lib/prisma";
import { requireUser } from "../lib/session";

const router = Router();
router.use(requireUser);

// GET /api/players/:xuid — a player's profile. The URL uses the xuid, not the
// gamertag: gamertags can change (and contain spaces), xuids never do.
router.get("/:xuid", async (req: Request, res: Response) => {
  const xuid = String(req.params.xuid);
  const player = await prisma.user.findUnique({ where: { xuid }, select: { id: true, xuid: true, gamertag: true, gamerpicUrl: true } });
  if (!player) {
    res.status(404).json({ error: "Player not found." });
    return;
  }
  const ranks = (await getPlayerRanks([player.id])).get(player.id) ?? null;
  res.json({ player: { ...player, ranks } });
});

export default router;
