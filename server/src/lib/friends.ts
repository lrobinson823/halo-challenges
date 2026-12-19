import prisma from "./prisma";

// The friendship between two users, if any, regardless of who sent it.
const pairWhere = (a: string, b: string) => ({
  OR: [
    { requesterId: a, addresseeId: b },
    { requesterId: b, addresseeId: a },
  ],
});

export type Relationship = "none" | "friends" | "sent" | "received";

// Find signed-up players whose gamertag starts with `query`, along with how
// each relates to the current user (so the page can show the right button).
export async function searchPlayers(meId: string, query: string) {
  // startsWith becomes SQL `LIKE 'query%'`, where % and _ are wildcards.
  // Prisma doesn't escape them, so we do: searching "a_b" means the literal text.
  const literal = query.replace(/[\\%_]/g, (c) => `\\${c}`);
  const players = await prisma.user.findMany({
    // Placeholders (created for admin test challenges) never signed up: hide them.
    where: { gamertag: { startsWith: literal, mode: "insensitive" }, id: { not: meId }, isPlaceholder: false },
    orderBy: { gamertag: "asc" },
    take: 10,
    select: { id: true, xuid: true, gamertag: true, gamerpicUrl: true },
  });

  // One query for all their friendships with me (not one per player).
  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [
        { requesterId: meId, addresseeId: { in: players.map((p) => p.id) } },
        { addresseeId: meId, requesterId: { in: players.map((p) => p.id) } },
      ],
    },
  });

  return players.map((p) => {
    const f = friendships.find((f) => f.requesterId === p.id || f.addresseeId === p.id);
    const relationship: Relationship = !f
      ? "none"
      : f.status === "accepted"
        ? "friends"
        : f.requesterId === meId
          ? "sent"
          : "received";
    return { ...p, friendshipId: f?.id ?? null, relationship };
  });
}

// Everything the Friends page shows: every friendship the user is part of,
// with the *other* person's profile, split into three lists.
export async function getFriendsOverview(meId: string) {
  const rows = await prisma.friendship.findMany({
    where: { OR: [{ requesterId: meId }, { addresseeId: meId }] },
    include: {
      requester: { select: { id: true, xuid: true, gamertag: true, gamerpicUrl: true } },
      addressee: { select: { id: true, xuid: true, gamertag: true, gamerpicUrl: true } },
    },
  });

  const entries = rows
    .map((f) => ({
      friendshipId: f.id,
      status: f.status,
      sentByMe: f.requesterId === meId,
      other: f.requesterId === meId ? f.addressee : f.requester,
    }))
    .sort((a, b) => a.other.gamertag.localeCompare(b.other.gamertag));

  return {
    friends: entries.filter((e) => e.status === "accepted"),
    incoming: entries.filter((e) => e.status === "pending" && !e.sentByMe),
    outgoing: entries.filter((e) => e.status === "pending" && e.sentByMe),
  };
}

// Only friends can challenge each other.
export async function areFriends(a: string, b: string) {
  const row = await prisma.friendship.findFirst({ where: { ...pairWhere(a, b), status: "accepted" } });
  return row !== null;
}

// Send a friend request. If they already asked *you*, this accepts theirs.
export async function sendFriendRequest(meId: string, otherId: string) {
  const accepted = await prisma.friendship.updateMany({
    where: { requesterId: otherId, addresseeId: meId, status: "pending" },
    data: { status: "accepted", acceptedAt: new Date() },
  });
  if (accepted.count > 0) return;

  const existing = await prisma.friendship.findFirst({ where: pairWhere(meId, otherId) });
  if (existing) return; // already friends or already requested

  try {
    await prisma.friendship.create({ data: { requesterId: meId, addresseeId: otherId } });
  } catch (error) {
    // P2002 = unique constraint: a request for this pair was created at the
    // same moment (double click). The database caught it, so nothing to do.
    if ((error as { code?: string }).code !== "P2002") throw error;
  }
}
