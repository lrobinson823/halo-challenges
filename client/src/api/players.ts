import type { Achievements, BettingRecord, CareerStats, ProfilePlayer, Rivalry } from "../types";
import { api } from "./client";

export async function fetchPlayer(
  xuid: string,
): Promise<{ player: ProfilePlayer; rivalry: Rivalry | null; betting: BettingRecord }> {
  const { data } = await api.get(`/players/${encodeURIComponent(xuid)}`);
  return data;
}

// Pin up to 3 of your unlocked achievements (replaces the list).
export async function saveShowcase(ids: string[]): Promise<string[]> {
  const { data } = await api.put("/players/me/showcase", { ids });
  return data.showcase;
}

export async function fetchAchievements(xuid: string): Promise<Achievements> {
  const { data } = await api.get(`/players/${encodeURIComponent(xuid)}/achievements`);
  return data;
}

export async function fetchCareerStats(xuid: string): Promise<CareerStats> {
  const { data } = await api.get(`/players/${encodeURIComponent(xuid)}/stats`);
  return data;
}
