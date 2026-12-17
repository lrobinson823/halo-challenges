import type { Challenge, ChallengeProgress, NewChallenge } from "../types";
import { api } from "./client";

export async function fetchChallenges(): Promise<Challenge[]> {
  const { data } = await api.get("/challenges");
  return data.challenges;
}

export async function fetchChallenge(id: string): Promise<{ challenge: Challenge; progress: ChallengeProgress | null }> {
  const { data } = await api.get(`/challenges/${id}`);
  return data;
}

export async function createChallenge(terms: NewChallenge): Promise<{ id: string }> {
  const { data } = await api.post("/challenges", terms);
  return data;
}

export type ChallengeResponse = "accept" | "decline" | "cancel" | "forfeit";

export async function respondToChallenge(id: string, response: ChallengeResponse) {
  await api.post(`/challenges/${id}/${response}`);
}
