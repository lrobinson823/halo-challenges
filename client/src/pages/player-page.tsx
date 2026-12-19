import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { fetchPlayer } from "../api/players";
import { CareerRankIcon, CsrBadge } from "../components/rank-badges";
import { csrLabel } from "../lib/ranks";
import { Gamerpic } from "../components/gamerpic";
import { useMe } from "../api/auth";
import { AchievementsPanel } from "../components/achievements-panel";
import { CareerStatsPanel } from "../components/career-stats-panel";
import type { Rivalry, RivalryResult } from "../types";

// A player's profile. The URL uses the xuid, not the gamertag: gamertags can
// change, xuids never do. Three tabs keep it short; the tab is in the URL
// (?tab=stats), so reloading or sharing keeps it.
const TABS = {
  overview: "Overview",
  stats: "Stats",
  achievements: "Achievements",
} as const;
type Tab = keyof typeof TABS;

export default function PlayerPage() {
  const { xuid = "" } = useParams();
  const { data: me } = useMe();
  const { hash } = useLocation();
  const [params, setParams] = useSearchParams();
  // Old links used #achievements; treat them like ?tab=achievements.
  const requested =
    params.get("tab") ?? (hash === "#achievements" ? "achievements" : null);
  const tab: Tab =
    requested && requested in TABS ? (requested as Tab) : "overview";
  const { data, isPending, isError } = useQuery({
    queryKey: ["player", xuid],
    queryFn: () => fetchPlayer(xuid),
  });

  if (isPending)
    return (
      <Page>
        <p className="text-zinc-500">Loading…</p>
      </Page>
    );
  if (isError)
    return (
      <Page>
        <p className="text-zinc-500">Player not found.</p>
      </Page>
    );

  const { player, rivalry } = data;
  const career = player.ranks?.career;
  const csr = player.ranks?.csr;
  const isMe = player.xuid === me?.xuid;
  return (
    <Page>
      <header className="flex items-center gap-4">
        <Gamerpic
          url={player.gamerpicUrl}
          gamertag={player.gamertag}
          size={80}
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="truncate text-3xl font-bold tracking-tight">
            {player.gamertag}
            {isMe && (
              <span className="ml-2 align-middle text-sm font-medium text-emerald-600 dark:text-emerald-400">
                You
              </span>
            )}
          </h1>
          {/* Quick look: career rank and ranked rank, whatever tab is open */}
          <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
            {career && (
              <span className="flex items-center gap-1.5">
                <CareerRankIcon ranks={player.ranks} size={22} />
                {career.name}
              </span>
            )}
            <CsrBadge ranks={player.ranks} />
          </div>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800"
      >
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() =>
              setParams(t === "overview" ? {} : { tab: t }, { replace: true })
            }
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === t
                ? "border-green-600 text-zinc-900 dark:text-zinc-100"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            {TABS[t]}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <>
          {rivalry && (
            <RivalrySection rivalry={rivalry} name={player.gamertag} />
          )}
          <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
            <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
              Career rank
            </h2>
            {career ? (
              <div className="flex items-center gap-4">
                <CareerRankIcon ranks={player.ranks} size={72} />
                <div className="flex flex-1 flex-col gap-2">
                  <p className="text-lg font-semibold">
                    {career.name}{" "}
                    <span className="font-normal text-zinc-500">
                      · Rank {career.rank} of 272
                    </span>
                  </p>
                  {career.rank >= 272 ? (
                    <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                      Max rank reached
                    </p>
                  ) : (
                    career.xpRequired > 0 && (
                      <>
                        {/* XP earned in this rank, out of XP needed */}
                        <div className="h-2 w-full overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800">
                          <div
                            className="h-full bg-green-600"
                            style={{
                              width: `${Math.min(100, (career.xp / career.xpRequired) * 100)}%`,
                            }}
                          />
                        </div>
                        <p className="text-sm text-zinc-500">
                          {career.xp.toLocaleString()} /{" "}
                          {career.xpRequired.toLocaleString()} XP to next rank
                        </p>
                      </>
                    )
                  )}
                </div>
              </div>
            ) : (
              <p className="text-zinc-500">Not available.</p>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
            <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
              Ranked Arena · this season
            </h2>
            <div className="flex items-center gap-3">
              <CsrBadge ranks={player.ranks} />
              {csrLabel(csr) ? (
                <span className="text-zinc-500">CSR {csr!.value}</span>
              ) : csr?.placementLeft ? (
                <span className="text-zinc-500">
                  {csr.placementLeft} placement matches left
                </span>
              ) : null}
            </div>
          </section>
          {player.ranks?.fetchedAt && (
            <p className="text-xs text-zinc-500">
              Updated {new Date(player.ranks.fetchedAt).toLocaleString()} ·
              refreshes every 15 minutes
            </p>
          )}
        </>
      )}
      {tab === "stats" && <CareerStatsPanel xuid={player.xuid} />}
      {tab === "achievements" && (
        <AchievementsPanel xuid={player.xuid} isMe={isMe} />
      )}
    </Page>
  );
}

// Your all-time record against this player, plus your latest challenges.
function RivalrySection({
  rivalry: r,
  name,
}: {
  rivalry: Rivalry;
  name: string;
}) {
  const verdict =
    r.wins > r.losses
      ? "You lead the series"
      : r.losses > r.wins
        ? `${name} leads the series`
        : r.played
          ? "Series tied"
          : null;
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
      <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
        Your record vs {name}
      </h2>
      {r.played === 0 ? (
        <p className="text-zinc-500">No finished 1v1s against {name} yet.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-6">
            <Stat
              label="Wins"
              value={r.wins}
              className="text-green-600 dark:text-green-400"
            />
            <Stat
              label="Losses"
              value={r.losses}
              className="text-red-600 dark:text-red-400"
            />
            <Stat label="Draws" value={r.draws} />
            {r.expired > 0 && (
              <Stat
                label="Expired"
                value={r.expired}
                className="text-zinc-400"
              />
            )}
            <div className="ml-auto flex flex-col items-end text-sm">
              {verdict && <span className="font-medium">{verdict}</span>}
              {r.streak && r.streak.count > 1 && (
                <span className="text-zinc-500">
                  {r.streak.kind === "win" ? "🔥 You've won" : "You've lost"}{" "}
                  the last {r.streak.count}
                </span>
              )}
            </div>
          </div>
          <ul className="flex flex-col divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
            {r.recent.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/challenges/${c.id}`}
                  className="flex items-center gap-3 py-2 hover:underline"
                >
                  <ResultTag result={c.result} />
                  <span className="flex-1">{c.description}</span>
                  {c.forfeited && (
                    <span className="text-xs text-zinc-500">forfeit</span>
                  )}
                  {c.completedAt && (
                    <span className="text-xs text-zinc-500">
                      {new Date(c.completedAt).toLocaleDateString()}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  className = "",
}: {
  label: string;
  value: number;
  className?: string;
}) {
  return (
    <div className="flex flex-col">
      <span className={`text-3xl font-bold tabular-nums ${className}`}>
        {value}
      </span>
      <span className="text-xs tracking-wide text-zinc-500 uppercase">
        {label}
      </span>
    </div>
  );
}

const RESULT_STYLES: Record<RivalryResult, [string, string]> = {
  win: [
    "W",
    "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  ],
  loss: ["L", "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"],
  draw: ["D", "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"],
  expired: ["–", "bg-zinc-100 text-zinc-500 dark:bg-zinc-900"],
};

function ResultTag({ result }: { result: RivalryResult }) {
  const [letter, style] = RESULT_STYLES[result];
  return (
    <span
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded text-xs font-bold ${style}`}
      title={result}
    >
      {letter}
    </span>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 p-6">
      {children}
    </main>
  );
}
