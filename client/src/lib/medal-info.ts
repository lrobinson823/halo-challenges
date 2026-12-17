// Plain-language explanations of Halo's medal categories and difficulty
// tiers. Halo's API gives each medal a type and difficulty but doesn't
// explain them, so these are ours.

export const MEDAL_TYPES = {
  spree: {
    label: "Sprees",
    explain: "Earned for racking up kills (or driver assists) in a row without dying. Your spree resets when you die.",
  },
  multikill: {
    label: "Multikills",
    explain: "Earned for killing several enemies in quick succession: each kill has to come within a few seconds of the last.",
  },
  skill: {
    label: "Skill",
    explain: "Earned for difficult or precise plays, like headshots, long-range snipes, and kills that take good aim or timing.",
  },
  style: {
    label: "Style",
    explain: "Earned for flashy or situational kills: from behind, at the last second, while airborne, and so on.",
  },
  proficiency: {
    label: "Proficiency",
    explain: "Earned for kills with specific weapons, equipment, or vehicles.",
  },
  mode: {
    label: "Game modes",
    explain:
      "Earned by playing objective modes (Capture the Flag, Oddball, Strongholds, King of the Hill, Infection, and others). Only possible in matches of that mode, so check the playlist before challenging someone to one.",
  },
} as const;

export const MEDAL_DIFFICULTIES = {
  normal: { label: "Normal", explain: "Common. You'll earn these in most matches." },
  heroic: { label: "Heroic", explain: "Takes some effort. Earned in a good match." },
  legendary: { label: "Legendary", explain: "Rare. A standout play." },
  mythic: { label: "Mythic", explain: "Very rare. Many players never earn some of these." },
} as const;

export const medalTypeLabel = (type: string) => MEDAL_TYPES[type as keyof typeof MEDAL_TYPES]?.label ?? type;

// Tailwind classes per difficulty, for small coloured labels.
export const DIFFICULTY_STYLES: Record<string, string> = {
  normal: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300",
  heroic: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  legendary: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  mythic: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
};
