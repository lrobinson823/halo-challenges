import type { Leaderboard, LeaderboardScope } from "../types";
import { api } from "./client";

export async function fetchLeaderboard(scope: LeaderboardScope, limit = 50): Promise<Leaderboard> {
  const { data } = await api.get("/leaderboard", { params: { scope, limit } });
  return data;
}
