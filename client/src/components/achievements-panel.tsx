import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENTS_BY_ID,
  goalText,
  thresholdText,
  TIER_NAMES,
  TOTAL_TIERS,
  tierRewardPoints,
  tierScore,
  type Achievement,
  type AchievementCategory,
} from "../../../shared/achievements";
import { fetchMedals } from "../api/medals";
import { fetchAchievements } from "../api/players";
import type { AchievementProgress } from "../types";
import { MedalIcon } from "./medal-icon";

// A player's achievements: a summary, category filters, and one card per
// achievement with its tiers and progress to the next one.

const TIER_STYLES = [
  { text: "text-amber-700 dark:text-amber-600", dot: "bg-amber-700", ring: "ring-amber-700/40" }, // Bronze
  { text: "text-zinc-500 dark:text-zinc-300", dot: "bg-zinc-400", ring: "ring-zinc-400/50" }, // Silver
  { text: "text-yellow-600 dark:text-yellow-400", dot: "bg-yellow-500", ring: "ring-yellow-500/50" }, // Gold
  { text: "text-teal-600 dark:text-teal-300", dot: "bg-teal-400", ring: "ring-teal-400/50" }, // Platinum
  { text: "text-sky-600 dark:text-sky-400", dot: "bg-sky-500", ring: "ring-sky-500/50" }, // Diamond
  { text: "text-fuchsia-700 dark:text-fuchsia-400", dot: "bg-fuchsia-600", ring: "ring-fuchsia-600/50" }, // Onyx
];

type Filter = AchievementCategory | "all";

export function AchievementsPanel({ xuid, isMe }: { xuid: string; isMe: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const { data, isPending, isError } = useQuery({
    queryKey: ["achievements", xuid],
    queryFn: () => fetchAchievements(xuid),
  });
  // Viewing achievements records new unlocks, which pay points and raise the
  // score: refresh the header balance, the profile score and the bell.
  const queryClient = useQueryClient();
  const score = data?.score;
  useEffect(() => {
    if (score === undefined) return;
    queryClient.invalidateQueries({ queryKey: ["points"] });
    queryClient.invalidateQueries({ queryKey: ["player", xuid] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  }, [score, xuid, queryClient]);
  // Medal sprites, for medal achievements' icons (cached forever: medals don't change).
  const { data: medals } = useQuery({ queryKey: ["medals"], queryFn: fetchMedals, staleTime: Infinity });
  const spriteOf = new Map(medals?.map((m) => [String(m.nameId), m.spriteIndex]));

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">Achievements</h2>
        {data && <Summary items={data.achievements} score={data.score} />}
      </div>

      {isPending && <p className="text-zinc-500">Checking achievements… (the first time reads career totals from Halo)</p>}
      {isError && <p className="text-zinc-500">Couldn't load achievements.</p>}
      {data?.haloError && <p className="text-sm text-amber-700 dark:text-amber-400">{data.haloError}</p>}

      {data && (
        <>
          <div role="tablist" aria-label="Achievement categories" className="flex flex-wrap gap-1.5">
            {(["all", ...Object.keys(ACHIEVEMENT_CATEGORIES)] as Filter[]).map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 text-sm ${
                  filter === f
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                {f === "all" ? "All" : ACHIEVEMENT_CATEGORIES[f].label}
              </button>
            ))}
          </div>
          {filter !== "all" && <p className="-mt-2 text-xs text-zinc-500">{ACHIEVEMENT_CATEGORIES[filter].help}</p>}

          <div className="grid gap-3 sm:grid-cols-2">
            {data.achievements
              .filter((p) => filter === "all" || ACHIEVEMENTS_BY_ID.get(p.id)?.category === filter)
              .map((p) => {
                const a = ACHIEVEMENTS_BY_ID.get(p.id);
                if (!a) return null; // removed from the catalog since
                return <AchievementCard key={p.id} a={a} p={p} sprite={a.medalId ? spriteOf.get(a.medalId) : undefined} />;
              })}
          </div>
          {data.haloUpdatedAt && (
            <p className="text-xs text-zinc-500">
              Halo totals updated {new Date(data.haloUpdatedAt).toLocaleString()} · refresh daily
              {isMe && ". 1v1 and points achievements update right away."}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Summary({ items, score }: { items: AchievementProgress[]; score: number }) {
  const unlocked = items.reduce((n, p) => n + p.tiers.filter(Boolean).length, 0);
  const maxed = items.filter((p) => p.tiers.length > 0 && p.tiers.every(Boolean)).length;
  return (
    <span className="text-sm text-zinc-500">
      <span className="font-semibold text-fuchsia-700 dark:text-fuchsia-300">🌠 {score.toLocaleString()}</span> score ·{" "}
      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{unlocked}</span> / {TOTAL_TIERS} tiers
      {maxed > 0 && <> · {maxed} maxed out</>}
    </span>
  );
}

function AchievementCard({ a, p, sprite }: { a: Achievement; p: AchievementProgress; sprite?: number }) {
  // Tiers reached: unlocked ones count even if the number later dropped.
  const reached = Math.max(
    p.tiers.filter(Boolean).length,
    p.value === null ? 0 : a.tiers.filter((t) => p.value! >= t).length,
  );
  const maxed = reached >= a.tiers.length;
  const current = reached > 0 ? TIER_STYLES[reached - 1] : null;
  const next = maxed ? null : reached; // index of the next tier
  const prevThreshold = reached > 0 ? a.tiers[reached - 1] : 0;
  const pct =
    next === null || p.value === null
      ? 100
      : Math.max(0, Math.min(100, ((p.value - prevThreshold) / (a.tiers[next] - prevThreshold)) * 100));

  return (
    <div
      className={`flex gap-3 rounded-lg border p-3 ${
        maxed
          ? "border-fuchsia-300 bg-fuchsia-50/50 dark:border-fuchsia-900 dark:bg-fuchsia-950/20"
          : "border-zinc-200 dark:border-zinc-800"
      } ${reached === 0 ? "opacity-80" : ""}`}
    >
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-2xl ring-2 dark:bg-zinc-900 ${
          current?.ring ?? "ring-transparent grayscale"
        }`}
      >
        {sprite !== undefined ? <MedalIcon spriteIndex={sprite} name={a.name} size={34} /> : <span aria-hidden>{a.icon}</span>}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{a.name}</span>
          <span className={`shrink-0 text-xs font-semibold ${current?.text ?? "text-zinc-400"}`}>
            {reached > 0 ? TIER_NAMES[reached - 1] : "Locked"}
          </span>
        </div>

        <p className="text-xs text-zinc-500">
          {maxed ? goalText(a, a.tiers.length - 1) + " ✓" : goalText(a, next!)}
          {next !== null && (
            <span className="text-zinc-400">
              {" "}
              · {TIER_NAMES[next]}: +{tierScore(next + 1)} score, +{tierRewardPoints(next + 1)} pts
            </span>
          )}
        </p>

        {/* Progress toward the next tier */}
        <div
          role="progressbar"
          aria-label={`${a.name} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pct)}
          className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
        >
          <div className={`h-full rounded-full ${maxed ? "bg-fuchsia-500" : "bg-green-500"}`} style={{ width: `${pct}%` }} />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-500 tabular-nums">
            {p.value === null
              ? "Waiting for Halo data"
              : a.labels
                ? `Best: ${reached > 0 ? thresholdText(a, reached - 1) : "none yet"}${next !== null ? ` · next: ${thresholdText(a, next)}` : ""}`
                : `${p.value.toLocaleString()}${next !== null ? ` / ${a.tiers[next].toLocaleString()}` : ""} ${a.unit}`}
          </span>
          {/* One dot per tier: filled = unlocked (hover for the date) */}
          <span className="flex gap-1">
            {a.tiers.map((t, i) => (
              <span
                key={t}
                title={`${TIER_NAMES[i]}: ${goalText(a, i)}${p.tiers[i] ? ` · unlocked ${new Date(p.tiers[i]!).toLocaleDateString()}` : ""}`}
                className={`h-2 w-2 rounded-full ${i < reached ? TIER_STYLES[i].dot : "bg-zinc-200 dark:bg-zinc-800"}`}
              />
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}
