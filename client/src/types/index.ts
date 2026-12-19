// The shapes of the data the server sends. Dates arrive as ISO strings
// (JSON has no Date type), e.g. "2026-12-16T21:30:00.000Z".
import type { Format, PlaylistFilter } from "../../../shared/challenge-rules";

export type CurrentUser = { id: string; xuid: string; gamertag: string; gamerpicUrl: string | null; isAdmin: boolean };

export type RankSummary = {
  career: { rank: number; name: string; xp: number; xpRequired: number } | null;
  csr: { value: number; tier: string; subTier: number; placementLeft: number } | null;
  fetchedAt: string | null;
};

export type Player = { id: string; xuid: string; gamertag: string; gamerpicUrl: string | null; ranks: RankSummary | null };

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
  metricKind: "stat" | "medal";
  metricKey: string; // a stat key, or a medal nameId as text
  target: number | null;
  matchCount: number | null;
  playlist: PlaylistFilter;
  durationDays: number;
  betAmount: number | null; // whole dollars; null = no bet
  betPoints: number | null; // in-app points per player; null = no stake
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
  metricKind: "stat" | "medal";
  metricKey: string; // a stat key, or a medal nameId as text
  target: number | null;
  matchCount: number | null;
  playlist: PlaylistFilter;
  durationDays: number;
  betAmount: number | null;
  betPoints: number | null;
};

export type AdminStatus = {
  serviceAccount: { gamertag: string; connectedAt: string } | null;
  medalCount: number;
  careerRankCount: number;
};

// Daily & weekly challenges (our own, the same for everyone).
export type RotatingChallenge = {
  id: string;
  title: string;
  kind: "stat" | "medal" | "wins" | "matches";
  rankedOnly: boolean;
  difficulty: "easy" | "medium" | "hard";
  points: number;
  target: number;
  progress: number;
  complete: boolean;
  claimedAt: string | null;
  medalSpriteIndex: number | null;
};

export type RotatingSet = { start: string; end: string; challenges: RotatingChallenge[] };

export type RotatingChallenges = { daily: RotatingSet; weekly: RotatingSet; syncError: string | null };

export type PointsEntry = { id: string; amount: number; reason: string; description: string; createdAt: string };

export type Points = { balance: number; history: PointsEntry[] };

export type NotificationType = "challenge_won" | "challenge_lost" | "challenge_draw" | "challenge_expired" | "challenge_forfeited";

export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  challengeId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type Notifications = { items: AppNotification[]; unread: number };

export type LeaderboardScope = "everyone" | "friends";

export type LeaderboardEntry = {
  rank: number;
  xuid: string;
  gamertag: string;
  gamerpicUrl: string | null;
  points: number;
  wins: number;
};

export type Leaderboard = { entries: LeaderboardEntry[]; me: LeaderboardEntry | null; total: number };
