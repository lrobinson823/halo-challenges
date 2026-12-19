import type { Achievements, CareerStats, Player, Rivalry } from "../types";
import { api } from "./client";

export async function fetchPlayer(xuid: string): Promise<{ player: Player; rivalry: Rivalry | null }> {
  const { data } = await api.get(`/players/${encodeURIComponent(xuid)}`);
  return data;
}

export async function fetchAchievements(xuid: string): Promise<Achievements> {
  const { data } = await api.get(`/players/${encodeURIComponent(xuid)}/achievements`);
  return data;
}

export async function fetchCareerStats(xuid: string): Promise<CareerStats> {
  const { data } = await api.get(`/players/${encodeURIComponent(xuid)}/stats`);
  return data;
}
