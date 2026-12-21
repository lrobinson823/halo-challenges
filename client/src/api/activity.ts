import type { ActivityItem } from "../types";
import { api } from "./client";

export async function fetchActivity(limit = 30): Promise<ActivityItem[]> {
  const { data } = await api.get("/activity", { params: { limit } });
  return data.items;
}
