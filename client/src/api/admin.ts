import type { AdminStatus, NewChallenge } from "../types";
import { api } from "./client";

export async function fetchAdminStatus(): Promise<AdminStatus> {
  const { data } = await api.get("/admin");
  return data;
}

export async function syncCatalogs(): Promise<{ medals: number; careerRanks: number }> {
  const { data } = await api.post("/admin/sync");
  return data;
}

// Test challenges (admin only): look up an exact gamertag, then challenge them.
export async function lookupGamertag(gamertag: string): Promise<{ xuid: string; gamertag: string }> {
  const { data } = await api.get("/admin/players/lookup", { params: { gamertag } });
  return data.player;
}

export async function createTestChallenge(
  input: Omit<NewChallenge, "opponentId"> & { gamertag: string; startAt: string | null },
): Promise<{ id: string }> {
  const { data } = await api.post("/admin/test-challenges", input);
  return data;
}
