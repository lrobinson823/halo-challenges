import { Router, type Request, type Response } from "express";
import { getPlayerRanks } from "../lib/player-ranks";
import prisma from "../lib/prisma";
import { getRivalry } from "../lib/rivalry";
import { currentUser, requireUser } from "../lib/session";
import { z } from "zod";
import {
  getAchievementScore,
  getAchievementsFor,
  getCareerStatsFor,
  getShowcase,
  setShowcase,
  SHOWCASE_SIZE,
} from "../lib/achievements";
import { getBettingRecord } from "../lib/betting";

const router = Router();
router.use(requireUser);

// GET /api/players/:xuid — a player's profile. The URL uses the xuid, not the
// gamertag: gamertags can change (and contain spaces), xuids never do.
router.get("/:xuid", async (req: Request, res: Response) => {
  const xuid = String(req.params.xuid);
  const player = await prisma.user.findUnique({ where: { xuid }, select: { id: true, xuid: true, gamertag: true, gamerpicUrl: true, showcase: true } });
  if (!player) {
    res.status(404).json({ error: "Player not found." });
    return;
  }
  // Your record against them (not shown on your own profile).
  const me = currentUser(req);
  const { showcase: pinned, ...profile } = player;
  const [ranks, rivalry, achievementScore, betting, showcase] = await Promise.all([
    getPlayerRanks([player.id]).then((r) => r.get(player.id) ?? null),
    player.id === me.id ? null : getRivalry(me.id, player.id),
    getAchievementScore(player.id),
    getBettingRecord(player.id),
    getShowcase(player.id, pinned),
  ]);
  res.json({ player: { ...profile, ranks, achievementScore, showcase }, rivalry, betting });
});

// PUT /api/players/me/showcase: pin up to 3 of your unlocked achievements.
const showcaseBody = z.object({ ids: z.array(z.string().max(64)).max(SHOWCASE_SIZE) });
router.put("/me/showcase", async (req: Request, res: Response) => {
  const body = showcaseBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: `Pick up to ${SHOWCASE_SIZE} achievements.` });
    return;
  }
  res.json({ showcase: await setShowcase(currentUser(req).id, body.data.ids) });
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
