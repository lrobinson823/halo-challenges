import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { listNotifications, markAllRead, setNotificationRead } from "../lib/notifications";
import { currentUser, requireUser } from "../lib/session";

const router = Router();
router.use(requireUser);

// GET /api/notifications — my latest, plus the unread count for the badge.
router.get("/", async (req: Request, res: Response) => {
  res.json(await listNotifications(currentUser(req).id));
});

// POST /api/notifications/read-all
router.post("/read-all", async (req: Request, res: Response) => {
  await markAllRead(currentUser(req).id);
  res.status(204).end();
});

// POST /api/notifications/:id/read and /:id/unread
for (const [action, read] of [["read", true], ["unread", false]] as const) {
  router.post(`/:id/${action}`, async (req: Request, res: Response) => {
    const id = z.uuid().safeParse(req.params.id);
    const ok = id.success && (await setNotificationRead(currentUser(req).id, id.data, read));
    res.status(ok ? 204 : 404).end();
  });
}

export default router;
