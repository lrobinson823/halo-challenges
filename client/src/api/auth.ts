import { useQuery } from "@tanstack/react-query";
import type { CurrentUser } from "../types";
import { api } from "./client";

export async function fetchMe(): Promise<CurrentUser | null> {
  const { data } = await api.get("/auth/me");
  return data.user;
}

export async function logout() {
  await api.post("/auth/logout");
}

// Sign-in is a full-page redirect to Microsoft (not an API call), so it's a
// plain link to this URL.
export const loginUrl = (purpose?: "service") => `/api/auth/login${purpose ? `?purpose=${purpose}` : ""}`;

// Who's signed in. Any component can call this; TanStack Query fetches it
// once and shares the answer (that's what the queryKey identifies).
export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: fetchMe, staleTime: 5 * 60 * 1000 });
}
