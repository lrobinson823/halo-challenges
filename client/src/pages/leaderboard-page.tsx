import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { useMe } from "../api/auth";
import { fetchLeaderboard } from "../api/leaderboard";
import { LeaderboardTable } from "../components/leaderboard-table";
import type { LeaderboardKind, LeaderboardScope } from "../types";

// The boards, in the order the picker shows them. `about` explains how each
// one ranks, under the picker.
const BOARDS: { id: LeaderboardKind; label: string; about: string }[] = [
  {
    id: "points",
    label: "Points",
    about:
      "Ranked by points balance. Earn points from daily and weekly challenges, achievement rewards and winning stakes. " +
      "Points held in an active stake come back on the board when the challenge ends.",
  },
  {
    id: "month",
    label: "This month",
    about: "Points gained since the 1st of the month (UTC): earnings minus stakes lost. Everyone starts at 0 each month.",
  },
  {
    id: "score",
    label: "Achievement score",
    about: "Ranked by achievement score: every achievement tier you unlock adds to it, from Bronze to Onyx. It can't be spent.",
  },
  {
    id: "wins",
    label: "1v1 wins",
    about: "Ranked by 1v1 challenges won, all time. Forfeit wins count; draws and expired challenges don't.",
  },
];

const isKind = (v: string | null): v is LeaderboardKind => BOARDS.some((b) => b.id === v);

// Public page: anyone can see the overall boards; the Friends tab needs sign-in.
export default function LeaderboardPage() {
  const { data: me } = useMe();
  const [params, setParams] = useSearchParams();
  // Both choices live in the URL (?by=score&scope=friends), like the Challenges
  // page tabs: reloading keeps your place and you can link straight to a board.
  const scope: LeaderboardScope = me && params.get("scope") === "friends" ? "friends" : "everyone";
  const byParam = params.get("by");
  const by: LeaderboardKind = isKind(byParam) ? byParam : "points";
  const board = BOARDS.find((b) => b.id === by)!;

  const { data, isPending, isError } = useQuery({
    queryKey: ["leaderboard", scope, by],
    queryFn: () => fetchLeaderboard(scope, by),
  });

  // Change one setting and keep the other; defaults stay out of the URL.
  const choose = (next: { scope?: LeaderboardScope; by?: LeaderboardKind }) => {
    const s = next.scope ?? scope;
    const b = next.by ?? by;
    setParams({ ...(b !== "points" && { by: b }), ...(s !== "everyone" && { scope: s }) }, { replace: true });
  };

  const tabs: { id: LeaderboardScope; label: string }[] = [
    { id: "everyone", label: "Everyone" },
    ...(me ? [{ id: "friends" as const, label: "Friends" }] : []),
  ];
  const monthName = new Date().toLocaleString(undefined, { month: "long", timeZone: "UTC" });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold">Leaderboard</h1>

      {/* What to rank by: a segmented control (one choice at a time). */}
      <div className="flex flex-col gap-2">
        <div
          role="radiogroup"
          aria-label="Rank by"
          className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 sm:grid-cols-4 dark:bg-zinc-900"
        >
          {BOARDS.map((b) => (
            <button
              key={b.id}
              role="radio"
              aria-checked={by === b.id}
              onClick={() => choose({ by: b.id })}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${
                by === b.id
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {b.id === "month" ? monthName : b.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{board.about}</p>
      </div>

      {tabs.length > 1 && (
        <div role="tablist" className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={scope === t.id}
              onClick={() => choose({ scope: t.id })}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                scope === t.id
                  ? "border-green-600 text-zinc-900 dark:text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {isPending ? (
        <p className="text-zinc-500">Loading…</p>
      ) : isError || !data ? (
        <p className="text-red-600">Couldn't load the leaderboard.</p>
      ) : (
        <>
          <LeaderboardTable board={data} />
          <p className="text-xs text-zinc-500">
            {data.total.toLocaleString()} {data.total === 1 ? "player" : "players"}
            {scope === "friends" ? " (you and your friends)" : ""}. Tied players share a rank.
          </p>
        </>
      )}
    </main>
  );
}
