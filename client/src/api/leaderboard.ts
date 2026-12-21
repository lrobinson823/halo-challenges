import type { Leaderboard, LeaderboardKind, LeaderboardScope } from "../types";
import { api } from "./client";

export async function fetchLeaderboard(
  scope: LeaderboardScope,
  by: LeaderboardKind = "points",
  limit = 50,
): Promise<Leaderboard> {
  const { data } = await api.get("/leaderboard", { params: { scope, by, limit } });
  return data;
}
