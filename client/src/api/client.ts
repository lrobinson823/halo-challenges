import axios from "axios";

// One axios instance for every API call. "/api" is forwarded to the Express
// server by Vite's proxy (see vite.config.ts). withCredentials sends the
// session cookie along.
export const api = axios.create({ baseURL: "/api", withCredentials: true });

// The server's error message ({ error: "..." }), or a generic one.
export function errorMessage(error: unknown) {
  const message = (error as { response?: { data?: { error?: string } } }).response?.data?.error;
  return message ?? "Something went wrong. Please try again.";
}
