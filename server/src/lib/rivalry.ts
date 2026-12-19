import prisma from "./prisma";
import { describeRow } from "./challenges";

// Head-to-head record between two players across all their 1v1 challenges,
// from `meId`'s side. Only finished challenges count: completed ones give a
// win, loss or draw (no winner); expired ones (nobody hit the target in
// time) are counted separately. Pending, declined and cancelled never started.
export async function getRivalry(meId: string, otherId: string) {
  const pair = {
    OR: [
      { challengerId: meId, opponentId: otherId },
      { challengerId: otherId, opponentId: meId },
    ],
  };
  const finished = await prisma.challenge.findMany({
    where: { ...pair, status: { in: ["completed", "expired"] } },
    orderBy: { completedAt: "desc" },
  });

  const record = { wins: 0, losses: 0, draws: 0, expired: 0 };
  for (const c of finished) {
    if (c.status === "expired") record.expired++;
    else if (!c.winnerId) record.draws++;
    else if (c.winnerId === meId) record.wins++;
    else record.losses++;
  }

  // The latest few, newest first, with a one-line description for the list.
  const recent = await Promise.all(
    finished.slice(0, 5).map(async (c) => ({
      id: c.id,
      description: await describeRow(prisma, c),
      result: c.status === "expired" ? "expired" : !c.winnerId ? "draw" : c.winnerId === meId ? "win" : "loss",
      forfeited: c.forfeitedById !== null,
      completedAt: c.completedAt,
    })),
  );

  // Current streak: consecutive wins or losses, most recent first (draws and
  // expired challenges end a streak).
  let streakKind: "win" | "loss" | null = null;
  let streakCount = 0;
  for (const c of finished) {
    const kind = c.status === "completed" && c.winnerId ? (c.winnerId === meId ? "win" : "loss") : null;
    if (!kind || (streakKind && streakKind !== kind)) break;
    streakKind = kind;
    streakCount++;
  }
  const streak = streakKind ? { kind: streakKind, count: streakCount } : null;

  return { ...record, played: finished.length, streak, recent };
}
