// Challenge rules shared by the server (validation, progress) and the client
// (the creation form). Keeping one copy means the form and the checks always
// agree. No imports, no secrets: both sides can safely load it.

// Stats a challenge can measure. `field` is the key in Halo's per-match
// CoreStats. All of these are "more is better" counts, so totals make sense.
export const STATS = {
  kills: { label: "Kills", field: "Kills" },
  assists: { label: "Assists", field: "Assists" },
  headshots: { label: "Headshot kills", field: "HeadshotKills" },
  melee: { label: "Melee kills", field: "MeleeKills" },
  grenades: { label: "Grenade kills", field: "GrenadeKills" },
  powerWeapons: { label: "Power weapon kills", field: "PowerWeaponKills" },
  damage: { label: "Damage dealt", field: "DamageDealt" },
  callouts: { label: "Callout assists", field: "CalloutAssists" },
  vehicleDestroys: { label: "Vehicles destroyed", field: "VehicleDestroys" },
  hijacks: { label: "Hijacks", field: "Hijacks" },
} as const;
export type StatKey = keyof typeof STATS;
export const isStatKey = (k: string): k is StatKey => Object.hasOwn(STATS, k);

export const FORMATS = {
  first_to: {
    label: "First to",
    help: "Whoever reaches the target total first wins.",
    example: "First to 50 kills",
  },
  single_match: {
    label: "Best single match",
    help: "Whoever hits the target in one match first wins.",
    example: "25 kills in one match",
  },
  most_over_matches: {
    label: "Most over N matches",
    help: "Each player's next N matches count. Highest total wins.",
    example: "Most kills over 5 matches",
  },
} as const;
export type Format = keyof typeof FORMATS;
export const isFormat = (k: string): k is Format => Object.hasOwn(FORMATS, k);

export const PLAYLISTS = {
  any: "Any matchmaking",
  ranked: "Ranked only",
  social: "Social only",
} as const;
export type PlaylistFilter = keyof typeof PLAYLISTS;
export const isPlaylistFilter = (k: string): k is PlaylistFilter => Object.hasOwn(PLAYLISTS, k);

// Limits, checked on the server and used for the form's inputs.
export const LIMITS = {
  target: { min: 1, max: 100_000 },
  matchCount: { min: 1, max: 20 },
  durationDays: { min: 1, max: 30, default: 7 },
  betAmount: { min: 1, max: 1_000, default: 10 }, // whole dollars
  betPoints: { min: 10, max: 100_000, default: 100 }, // in-app points, per player
};

// Side bets: the app records the amount, nothing more. One copy of the
// explanation so the form, cards and detail page always say the same thing.
export const BET_EXPLANATION =
  "Side bets are a handshake between you and your friend. Halo Challenges never handles money: nothing is charged, held or paid out here. The app only records the amount you agreed on and who won. Settling up is up to the two of you.";

export const formatBet = (amount: number) => `$${amount.toLocaleString()}`;

// Points stakes: unlike cash, the app runs these itself.
export const POINTS_STAKE_EXPLANATION =
  "Points stakes are handled by the app. Your stake is held when you send (or accept) the challenge, so you can't spend it elsewhere. The winner gets both stakes. A draw, decline or cancel gives the points back.";

export const formatPoints = (amount: number) => `${amount.toLocaleString()} pts`;

// Daily & weekly challenges: how many per set, and what each difficulty pays.
// The server generates sets from these; the site shows them.
export type RotationDifficulty = "easy" | "medium" | "hard";
export const ROTATION_LAYOUT: Record<"daily" | "weekly", RotationDifficulty[]> = {
  daily: ["easy", "medium", "hard"],
  weekly: ["easy", "easy", "medium", "medium", "hard"],
};
export const ROTATION_POINTS: Record<"daily" | "weekly", Record<RotationDifficulty, number>> = {
  daily: { easy: 50, medium: 100, hard: 150 },
  weekly: { easy: 250, medium: 400, hard: 600 },
};

export type ChallengeTerms = {
  format: Format;
  metricKind: "stat" | "medal";
  metricKey: string; // a StatKey, or a medal nameId as text
  target: number | null; // first_to, single_match
  matchCount: number | null; // most_over_matches
  playlist: PlaylistFilter;
  durationDays: number;
  betAmount: number | null; // whole dollars; null = no bet
  betPoints: number | null; // in-app points per player; null = no stake
};

// A one-line, human description: shown in the form preview and on cards.
// `metricName` is the stat label or medal name (resolved by the caller).
export function describeChallenge(t: ChallengeTerms, metricName: string) {
  const where = t.playlist === "any" ? "" : ` in ${t.playlist} matches`;
  const within = ` within ${t.durationDays} day${t.durationDays === 1 ? "" : "s"}`;
  const n = (x: number | null) => (x ?? 0).toLocaleString();
  const metric = t.metricKind === "medal" ? `× ${metricName}` : ` ${metricName.toLowerCase()}`;

  switch (t.format) {
    case "first_to":
      return `First to ${n(t.target)}${metric}${where}${within}`;
    case "single_match":
      return `First to get ${n(t.target)}${metric} in a single match${where}${within}`;
    case "most_over_matches":
      return `Most ${t.metricKind === "medal" ? `${metricName} medals` : metricName.toLowerCase()} over each player's next ${n(t.matchCount)} matches${where}${within}`;
  }
}
