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

// The profile: a player plus their achievement score.
export type ProfilePlayer = Player & { achievementScore: number };

// One side of a betting record. won = the loser's share you took; lost = your
// share that went to the winner. Draws and expired 1v1s don't count.
export type BetSide = { won: number; lost: number; net: number; wins: number; losses: number };
export type BettingRecord = { points: BetSide; money: BetSide };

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
  rematchOfId: string | null; // set if this challenge is a rematch
  rematch: { id: string; status: ChallengeStatus } | null; // newest rematch made from this one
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

export type NotificationType =
  | "challenge_won"
  | "challenge_lost"
  | "challenge_draw"
  | "challenge_expired"
  | "challenge_forfeited"
  | "challenge_received"
  | "challenge_accepted"
  | "challenge_declined"
  | "challenge_cancelled"
  | "friend_request"
  | "friend_accepted"
  | "achievement_unlocked";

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

export type RivalryResult = "win" | "loss" | "draw" | "expired";

// Your record against another player (from your side).
export type Rivalry = {
  wins: number;
  losses: number;
  draws: number;
  expired: number;
  played: number;
  streak: { kind: "win" | "loss"; count: number } | null;
  recent: { id: string; description: string; result: RivalryResult; forfeited: boolean; completedAt: string | null }[];
};

export type Series = Pick<Rivalry, "wins" | "losses" | "draws" | "played">;

// One achievement's progress: its current value (null = no Halo data yet)
// and, per tier, when it was unlocked (null = not yet).
export type AchievementProgress = { id: string; value: number | null; tiers: (string | null)[] };

export type Achievements = {
  achievements: AchievementProgress[];
  score: number;
  haloUpdatedAt: string | null;
  haloError: string | null;
};

// Lifetime matchmade stats (a trimmed copy of Halo's service record).
export type CareerRecord = {
  wins: number;
  losses: number;
  ties: number;
  matches: number;
  timePlayed: string; // ISO 8601 duration
  core: Record<string, number>;
  modes: Record<string, Record<string, number | string>>;
  medals: { nameId: number; count: number }[];
};

export type CareerStats = { record: CareerRecord | null; fetchedAt: string | null; error: string | null };
