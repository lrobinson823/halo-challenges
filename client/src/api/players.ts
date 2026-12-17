import type { Player } from "../types";
import { api } from "./client";

export async function fetchPlayer(xuid: string): Promise<Player> {
  const { data } = await api.get(`/players/${encodeURIComponent(xuid)}`);
  return data.player;
}
