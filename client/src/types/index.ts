// The shapes of the data the server sends. Dates arrive as ISO strings
// (JSON has no Date type), e.g. "2026-12-16T21:30:00.000Z".
import type { Format, PlaylistFilter } from "../../../shared/challenge-rules";

export type CurrentUser = { id: string; xuid: string; gamertag: string; isAdmin: boolean };

export type RankSummary = {
  career: { rank: number; name: string; xp: number; xpRequired: number } | null;
  csr: { value: number; tier: string; subTier: number; placementLeft: number } | null;
  fetchedAt: string | null;
};

export type Player = { id: string; xuid: string; gamertag: string; ranks: RankSummary | null };

export type Relationship = "none" | "friends" | "sent" | "received";
export type FriendEntry = { friendshipId: string; player: Player };
export type FriendsOverview = { friends: FriendEntry[]; incoming: FriendEntry[]; outgoing: FriendEntry[] };
export type SearchResult = Player & { friendshipId: string | null; relationship: Relationship };

export type Medal = {
  nameId: number;
  name: string;
  description: string;
  type: string;
  difficulty: string;
  spriteIndex: number;
};

export type ChallengeStatus = "pending" | "active" | "completed" | "expired" | "declined" | "cancelled";

export type Challenge = {
  id: string;
  challengerId: string;
  opponentId: string;
  format: Format;
  metricKind: "stat" | "medal" | null;
  metricKey: string | null;
  target: number | null;
  matchCount: number | null;
  playlist: PlaylistFilter;
  durationDays: number;
  status: ChallengeStatus;
  createdAt: string;
  acceptedAt: string | null;
  deadline: string | null;
  completedAt: string | null;
  winnerId: string | null;
  forfeitedById: string | null;
  challenger: Player;
  opponent: Player;
  medal: Medal | null;
  description: string;
  iAmChallenger: boolean;
};

export type MatchLine = {
  matchId: string;
  startTime: string;
  endTime: string;
  outcome: number; // 1 tie, 2 win, 3 loss, 4 did not finish
  ranked: boolean;
  kills: number;
  deaths: number;
  assists: number;
  value: number;
  total: number | null;
  reachedTarget: boolean;
};

export type PlayerProgress = {
  value: number;
  matchesCounted: number;
  matches: MatchLine[];
  reachedAt: string | null;
  valueAtReach: number | null;
};

export type ChallengeProgress = {
  challenger: PlayerProgress;
  opponent: PlayerProgress;
  goal: number;
  leaderId: string | null;
  syncError: string | null;
};

export type NewChallenge = {
  opponentId: string;
  format: Format;
  metricKind: "stat" | "medal" | null;
  metricKey: string | null;
  target: number | null;
  matchCount: number | null;
  playlist: PlaylistFilter;
  durationDays: number;
};

export type AdminStatus = {
  serviceAccount: { gamertag: string; connectedAt: string } | null;
  medalCount: number;
  careerRankCount: number;
};
