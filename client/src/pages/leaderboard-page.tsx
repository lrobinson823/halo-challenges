import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { useMe } from "../api/auth";
import { fetchLeaderboard } from "../api/leaderboard";
import { LeaderboardTable } from "../components/leaderboard-table";
import type { LeaderboardScope } from "../types";

// Public page: anyone can see the overall board; the Friends tab needs sign-in.
export default function LeaderboardPage() {
  const { data: me } = useMe();
  const [params, setParams] = useSearchParams();
  // The tab lives in the URL (?scope=friends), like the Challenges page tabs.
  const scope: LeaderboardScope = me && params.get("scope") === "friends" ? "friends" : "everyone";
  const { data: board, isPending, isError } = useQuery({
    queryKey: ["leaderboard", scope],
    queryFn: () => fetchLeaderboard(scope),
  });

  const tabs: { id: LeaderboardScope; label: string }[] = [
    { id: "everyone", label: "Everyone" },
    ...(me ? [{ id: "friends" as const, label: "Friends" }] : []),
  ];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Leaderboard</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Ranked by points balance. Earn points by claiming daily and weekly challenges and by winning points stakes.
          Points held in an active stake come back on the board when the challenge ends.
        </p>
      </div>

      {tabs.length > 1 && (
        <div role="tablist" className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={scope === t.id}
              onClick={() => setParams(t.id === "everyone" ? {} : { scope: t.id })}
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
      ) : isError || !board ? (
        <p className="text-red-600">Couldn't load the leaderboard.</p>
      ) : (
        <>
          <LeaderboardTable board={board} />
          <p className="text-xs text-zinc-500">
            {board.total.toLocaleString()} {board.total === 1 ? "player" : "players"}
            {scope === "friends" ? " (you and your friends)" : ""}. Tied players share a rank.
          </p>
        </>
      )}
    </main>
  );
}
