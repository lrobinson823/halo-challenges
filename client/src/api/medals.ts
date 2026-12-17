import type { Medal } from "../types";
import { api } from "./client";

export async function fetchMedals(): Promise<Medal[]> {
  const { data } = await api.get("/medals");
  return data.medals;
}

// Image URLs served by our API (proxied from Halo).
export const MEDAL_SHEET_URL = "/api/images/medal-sheet.png";
export const careerRankIconUrl = (rank: number) => `/api/images/career-ranks/${rank}.png`;
