import type { Notifications } from "../types";
import { api } from "./client";

export async function fetchNotifications(): Promise<Notifications> {
  const { data } = await api.get("/notifications");
  return data;
}

export async function setNotificationRead(id: string, read: boolean): Promise<void> {
  await api.post(`/notifications/${id}/${read ? "read" : "unread"}`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post("/notifications/read-all");
}
