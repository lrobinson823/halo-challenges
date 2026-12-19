import type { Prisma } from "../generated/prisma/client";
import { notify } from "./notifications";
import prisma from "./prisma";
import { checkAchievementsInBackground } from "./achievements";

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
// Each outcome notifies the other person, in the same transaction as the change.
export async function sendFriendRequest(me: { id: string; gamertag: string }, otherId: string) {
  const outcome = await prisma.$transaction(async (tx) => {
    const accepted = await tx.friendship.updateMany({
      where: { requesterId: otherId, addresseeId: me.id, status: "pending" },
      data: { status: "accepted", acceptedAt: new Date() },
    });
    if (accepted.count > 0) {
      await notifyFriendAccepted(tx, me, otherId);
      return "accepted" as const;
    }
    const existing = await tx.friendship.findFirst({ where: pairWhere(me.id, otherId) });
    if (existing) return null; // already friends or already requested
    await tx.friendship.create({ data: { requesterId: me.id, addresseeId: otherId } });
    await notify(tx, [
      {
        userId: otherId,
        type: "friend_request",
        title: `${me.gamertag} sent you a friend request`,
        body: "Accept it to start challenging each other.",
      },
    ]);
    return "requested" as const;
  }).catch((error) => {
    // P2002 = unique constraint: a request for this pair was created at the
    // same moment (double click). The database caught it, so nothing to do.
    if ((error as { code?: string }).code !== "P2002") throw error;
    return null;
  });
  // After the save, so the check sees the new friendship ("Squad Up").
  if (outcome === "accepted") checkAchievementsInBackground(me.id, otherId);
}

// Accept a request sent to me. The rules are in the WHERE: right row, sent
// to me, still pending. Returns false if there was nothing to accept.
export async function acceptFriendRequest(me: { id: string; gamertag: string }, friendshipId: string) {
  const requesterId = await prisma.$transaction(async (tx) => {
    const row = await tx.friendship.findFirst({ where: { id: friendshipId, addresseeId: me.id, status: "pending" } });
    if (!row) return null;
    const { count } = await tx.friendship.updateMany({
      where: { id: friendshipId, addresseeId: me.id, status: "pending" },
      data: { status: "accepted", acceptedAt: new Date() },
    });
    if (!count) return null;
    await notifyFriendAccepted(tx, me, row.requesterId);
    return row.requesterId;
  });
  if (requesterId) checkAchievementsInBackground(me.id, requesterId); // after the save
  return requesterId !== null;
}

function notifyFriendAccepted(tx: Prisma.TransactionClient, me: { gamertag: string }, requesterId: string) {
  return notify(tx, [
    {
      userId: requesterId,
      type: "friend_accepted",
      title: `${me.gamertag} accepted your friend request`,
      body: "You're friends now. Send them a challenge!",
    },
  ]);
}
