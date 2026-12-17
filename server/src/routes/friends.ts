import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getFriendsOverview, searchPlayers, sendFriendRequest } from "../lib/friends";
import { getPlayerRanks } from "../lib/player-ranks";
import prisma from "../lib/prisma";
import { currentUser, requireUser } from "../lib/session";

// Every route here needs a signed-in user. Every write only touches rows the
// caller is allowed to touch: ids from the browser are never trusted alone.
const router = Router();
router.use(requireUser);

// GET /api/friends — friends, incoming requests, sent requests (with ranks).
router.get("/", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const overview = await getFriendsOverview(me.id);
  const all = [...overview.friends, ...overview.incoming, ...overview.outgoing];
  const ranks = await getPlayerRanks(all.map((e) => e.other.id)); // one lookup for everyone

  const withRanks = (list: typeof all) =>
    list.map((e) => ({ friendshipId: e.friendshipId, player: { ...e.other, ranks: ranks.get(e.other.id) ?? null } }));
  res.json({
    friends: withRanks(overview.friends),
    incoming: withRanks(overview.incoming),
    outgoing: withRanks(overview.outgoing),
  });
});

// GET /api/friends/search?q=gamertag
router.get("/search", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const q = z.string().trim().min(1).max(30).safeParse(req.query.q);
  if (!q.success) {
    res.json({ results: [] });
    return;
  }
  const results = await searchPlayers(me.id, q.data);
  const ranks = await getPlayerRanks(results.map((p) => p.id));
  res.json({ results: results.map((p) => ({ ...p, ranks: ranks.get(p.id) ?? null })) });
});

// POST /api/friends/requests  { userId } — send a request (or accept theirs).
router.post("/requests", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const body = z.object({ userId: z.uuid() }).safeParse(req.body);
  if (!body.success || body.data.userId === me.id) {
    res.status(400).json({ error: "Invalid player." });
    return;
  }
  const other = await prisma.user.findUnique({ where: { id: body.data.userId } });
  if (!other) {
    res.status(404).json({ error: "Player not found." });
    return;
  }
  await sendFriendRequest(me.id, other.id);
  res.status(204).end();
});

// POST /api/friends/:id/accept — only the person the request was sent *to*.
router.post("/:id/accept", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(404).end();
    return;
  }
  // The rules are in the WHERE: right row, sent to me, still pending.
  const { count } = await prisma.friendship.updateMany({
    where: { id: id.data, addresseeId: me.id, status: "pending" },
    data: { status: "accepted", acceptedAt: new Date() },
  });
  res.status(count ? 204 : 404).end();
});

// DELETE /api/friends/:id — decline, cancel, or unfriend (either person may).
router.delete("/:id", async (req: Request, res: Response) => {
  const me = currentUser(req);
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(404).end();
    return;
  }
  const { count } = await prisma.friendship.deleteMany({
    where: { id: id.data, OR: [{ requesterId: me.id }, { addresseeId: me.id }] },
  });
  res.status(count ? 204 : 404).end();
});

export default router;
