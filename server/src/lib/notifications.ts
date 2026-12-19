import type { NotificationType, Prisma } from "../generated/prisma/client";
import prisma from "./prisma";

export type NewNotification = {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  challengeId?: string;
};

// Create notifications. Takes a transaction (tx) so they're saved together
// with whatever caused them: no "you won" without the win.
export async function notify(tx: Prisma.TransactionClient, notifications: NewNotification[]) {
  if (notifications.length > 0) await tx.notification.createMany({ data: notifications });
}

// My latest notifications and how many are unread.
export async function listNotifications(userId: string, limit = 30) {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, type: true, title: true, body: true, challengeId: true, readAt: true, createdAt: true },
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { items, unread };
}

// Mark one as read or unread. `userId` in the where: you can only change your own.
export async function setNotificationRead(userId: string, id: string, read: boolean) {
  const { count } = await prisma.notification.updateMany({
    where: { id, userId },
    data: { readAt: read ? new Date() : null },
  });
  return count > 0;
}

export async function markAllRead(userId: string) {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}
