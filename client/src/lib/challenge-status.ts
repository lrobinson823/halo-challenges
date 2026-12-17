import type { Challenge } from "../types";

// "Sent Dec 16", "Ends Dec 23", "You forfeited · Test Rival won", …
export function statusText(c: Challenge, meId: string) {
  const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "?";
  const name = (id: string | null) =>
    id === meId ? "You" : id === c.challenger.id ? c.challenger.gamertag : c.opponent.gamertag;
  switch (c.status) {
    case "pending":
      return `Sent ${date(c.createdAt)}`;
    case "active":
      return `Ends ${date(c.deadline)}`;
    case "completed":
      if (c.forfeitedById) return `${name(c.forfeitedById)} forfeited · ${name(c.winnerId)} won`;
      return c.winnerId ? `${name(c.winnerId)} won` : "Draw";
    case "declined":
      return `Declined by ${name(c.opponentId)}`;
    case "cancelled":
      return `Cancelled by ${name(c.challengerId)}`;
    case "expired":
      return `Expired ${date(c.deadline)}`;
  }
}
