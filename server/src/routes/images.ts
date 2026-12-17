import { Router, type Request, type Response } from "express";
import { getServiceSpartanToken, haloServiceFetch } from "../lib/halo-service-account";
import prisma from "../lib/prisma";

// Serves Halo's official artwork by fetching it with the service account's
// token, instead of committing Microsoft's art to our repo. Public.
const router = Router();

const ONE_DAY = 24 * 60 * 60;
const IMAGES = "https://gamecms-hacs.svc.halowaypoint.com/hi";

const sendPng = (res: Response, body: Buffer) =>
  // Browsers may reuse it for a day without asking again.
  res.set({ "Content-Type": "image/png", "Cache-Control": `public, max-age=${ONE_DAY}` }).send(body);

// GET /api/images/medal-sheet.png — every medal icon in one image: a
// 16-column grid of 128px cells (the client shows one cell at a time).
// Kept in server memory for a day, so a flood of requests can't hammer Halo.
let medalSheet: { body: Buffer; fetchedAt: number } | null = null;

router.get("/medal-sheet.png", async (_req: Request, res: Response) => {
  if (!medalSheet || Date.now() - medalSheet.fetchedAt > ONE_DAY * 1000) {
    try {
      const response = await fetch(`${IMAGES}/Waypoint/file/medals/images/medal_sheet_med.png`, {
        headers: { "x-343-authorization-spartan": await getServiceSpartanToken() },
      });
      if (!response.ok) throw new Error(`Halo returned ${response.status}`);
      medalSheet = { body: Buffer.from(await response.arrayBuffer()), fetchedAt: Date.now() };
    } catch (error) {
      console.error("Medal sheet fetch failed", error);
      // Serve the old copy if we have one; otherwise give up for now.
      if (!medalSheet) {
        res.status(503).send("Medal images unavailable");
        return;
      }
    }
  }
  sendPng(res, medalSheet.body);
});

// GET /api/images/career-ranks/:rank.png — the icon for one career rank.
const rankIcons = new Map<number, Buffer>(); // 272 small icons at most

router.get("/career-ranks/:rank.png", async (req: Request, res: Response) => {
  const rank = Number(req.params.rank);
  if (!Number.isInteger(rank) || rank < 1) {
    res.status(404).end();
    return;
  }
  let body = rankIcons.get(rank);
  if (!body) {
    // The image path comes from our database, never from the URL, so callers
    // can't make us fetch arbitrary Halo files.
    const info = await prisma.careerRank.findUnique({ where: { rank } });
    if (!info) {
      res.status(404).end();
      return;
    }
    try {
      const response = await haloServiceFetch(`${IMAGES}/Images/file/${info.iconPath}`);
      body = Buffer.from(await response.arrayBuffer());
      rankIcons.set(rank, body);
    } catch (error) {
      console.error("Career rank icon fetch failed", error);
      res.status(503).end();
      return;
    }
  }
  sendPng(res, body);
});

export default router;
