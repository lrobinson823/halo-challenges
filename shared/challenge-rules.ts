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
    needsMetric: true,
  },
  single_match: {
    label: "Best single match",
    help: "Whoever hits the target in one match first wins.",
    needsMetric: true,
  },
  most_over_matches: {
    label: "Most over N matches",
    help: "Each player's next N matches count. Highest total wins.",
    needsMetric: true,
  },
  head_to_head: {
    label: "Head-to-head",
    help: "Play on opposing teams. First to win the target number of matches wins.",
    needsMetric: false,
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
};

export type ChallengeTerms = {
  format: Format;
  metricKind: "stat" | "medal" | null;
  metricKey: string | null; // a StatKey, or a medal nameId as text
  target: number | null; // first_to, single_match, head_to_head
  matchCount: number | null; // most_over_matches
  playlist: PlaylistFilter;
  durationDays: number;
};

// A one-line, human description: shown in the form preview and on cards.
// `metricName` is the stat label or medal name (resolved by the caller).
export function describeChallenge(t: ChallengeTerms, metricName: string | null) {
  const where = t.playlist === "any" ? "" : ` in ${t.playlist} matches`;
  const within = ` within ${t.durationDays} day${t.durationDays === 1 ? "" : "s"}`;
  const n = (x: number | null) => (x ?? 0).toLocaleString();
  const metric = t.metricKind === "medal" ? `× ${metricName}` : ` ${metricName?.toLowerCase()}`;

  switch (t.format) {
    case "first_to":
      return `First to ${n(t.target)}${metric}${where}${within}`;
    case "single_match":
      return `First to get ${n(t.target)}${metric} in a single match${where}${within}`;
    case "most_over_matches":
      return `Most ${t.metricKind === "medal" ? `${metricName} medals` : metricName?.toLowerCase()} over each player's next ${n(t.matchCount)} matches${where}${within}`;
    case "head_to_head":
      return `First to win ${n(t.target)} match${t.target === 1 ? "" : "es"} against each other${where}${within}`;
  }
}
