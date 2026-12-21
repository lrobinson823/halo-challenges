import type { Challenge, ChallengeProgress, NewChallenge, Series } from "../types";
import { api } from "./client";

export async function fetchChallenges(): Promise<Challenge[]> {
  const { data } = await api.get("/challenges");
  return data.challenges;
}

export async function fetchChallenge(
  id: string,
): Promise<{ challenge: Challenge; progress: ChallengeProgress | null; series: Series }> {
  const { data } = await api.get(`/challenges/${id}`);
  return data;
}

export async function createChallenge(terms: NewChallenge): Promise<{ id: string }> {
  const { data } = await api.post("/challenges", terms);
  return data;
}

export type ChallengeResponse = "accept" | "decline" | "cancel" | "forfeit";

export async function rematchChallenge(id: string): Promise<{ id: string; created: boolean }> {
  const { data } = await api.post(`/challenges/${id}/rematch`);
  return data;
}

// Settling a cash side bet (only a record: the app never moves money).
export async function markBetPaid(id: string) {
  await api.post(`/challenges/${id}/bet/paid`);
}

export async function confirmBetPaid(id: string) {
  await api.post(`/challenges/${id}/bet/confirm`);
}

export async function respondToChallenge(id: string, response: ChallengeResponse) {
  await api.post(`/challenges/${id}/${response}`);
}
