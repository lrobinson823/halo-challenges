import type { Points, RotatingChallenges } from "../types";
import { api } from "./client";

export async function fetchRotatingChallenges(): Promise<RotatingChallenges> {
  const { data } = await api.get("/rotating-challenges");
  return data;
}

export async function claimRotatingChallenge(id: string): Promise<{ points: number }> {
  const { data } = await api.post(`/rotating-challenges/${id}/claim`);
  return data;
}

export async function fetchPoints(): Promise<Points> {
  const { data } = await api.get("/points");
  return data;
}
