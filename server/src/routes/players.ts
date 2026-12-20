import { Router, type Request, type Response } from "express";
import { getPlayerRanks } from "../lib/player-ranks";
import prisma from "../lib/prisma";
import { getRivalry } from "../lib/rivalry";
import { currentUser, requireUser } from "../lib/session";
import { getAchievementScore, getAchievementsFor, getCareerStatsFor } from "../lib/achievements";
import { getBettingRecord } from "../lib/betting";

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
  // Your record against them (not shown on your own profile).
  const me = currentUser(req);
  const [ranks, rivalry, achievementScore, betting] = await Promise.all([
    getPlayerRanks([player.id]).then((r) => r.get(player.id) ?? null),
    player.id === me.id ? null : getRivalry(me.id, player.id),
    getAchievementScore(player.id),
    getBettingRecord(player.id),
  ]);
  res.json({ player: { ...player, ranks, achievementScore }, rivalry, betting });
});

// GET /api/players/:xuid/stats — lifetime matchmade career stats.
router.get("/:xuid/stats", async (req: Request, res: Response) => {
  const player = await prisma.user.findUnique({ where: { xuid: String(req.params.xuid) }, select: { id: true } });
  if (!player) {
    res.status(404).json({ error: "Player not found." });
    return;
  }
  res.json(await getCareerStatsFor(player.id));
});

// GET /api/players/:xuid/achievements — anyone's achievements and progress.
// Viewing them also records any newly reached tiers.
router.get("/:xuid/achievements", async (req: Request, res: Response) => {
  const player = await prisma.user.findUnique({ where: { xuid: String(req.params.xuid) }, select: { id: true } });
  if (!player) {
    res.status(404).json({ error: "Player not found." });
    return;
  }
  res.json(await getAchievementsFor(player.id));
});

export default router;
