import type { FriendsOverview, SearchResult } from "../types";
import { api } from "./client";

export async function fetchFriends(): Promise<FriendsOverview> {
  const { data } = await api.get("/friends");
  return data;
}

export async function searchPlayers(q: string): Promise<SearchResult[]> {
  const { data } = await api.get("/friends/search", { params: { q } });
  return data.results;
}

export async function sendFriendRequest(userId: string) {
  await api.post("/friends/requests", { userId });
}

export async function acceptFriendRequest(friendshipId: string) {
  await api.post(`/friends/${friendshipId}/accept`);
}

// Decline, cancel, or unfriend.
export async function removeFriendship(friendshipId: string) {
  await api.delete(`/friends/${friendshipId}`);
}
