import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { fetchPlayer } from "../api/players";
import { CareerRankIcon, CsrBadge } from "../components/rank-badges";
import { csrLabel } from "../lib/ranks";
import { Gamerpic } from "../components/gamerpic";
import { useMe } from "../api/auth";
import { AchievementsPanel, Showcase } from "../components/achievements-panel";
import { CareerStatsPanel } from "../components/career-stats-panel";
import { formatBet, formatPoints } from "../../../shared/challenge-rules";
import type { ReactNode } from "react";
import type { BetSettlement, BetSide, BettingRecord, Rivalry, RivalryResult } from "../types";

// A player's profile. The URL uses the xuid, not the gamertag: gamertags can
// change, xuids never do. Three tabs keep it short; the tab is in the URL
// (?tab=stats), so reloading or sharing keeps it.
const TABS = {
  overview: "Overview",
  stats: "Stats",
  betting: "Betting",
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

  const { player, rivalry, betting } = data;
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
          <h1 className="text-2xl font-bold tracking-tight break-words sm:text-3xl">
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
            <Link
              to={`?tab=achievements`}
              replace
              title="Achievement score: earned by unlocking achievement tiers"
              className="flex items-center gap-1 rounded-full bg-fuchsia-50 px-2 py-0.5 text-xs font-semibold text-fuchsia-700 tabular-nums hover:bg-fuchsia-100 dark:bg-fuchsia-950/40 dark:text-fuchsia-300 dark:hover:bg-fuchsia-950/70"
            >
              <span aria-hidden>🌠</span>
              {player.achievementScore.toLocaleString()}
              <span className="sr-only">achievement score</span>
            </Link>
          </div>
        </div>
      </header>

      <Showcase items={player.showcase} isMe={isMe} />

      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800"
      >
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() =>
              setParams(t === "overview" ? {} : { tab: t }, { replace: true })
            }
            className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap sm:px-4 ${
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
      {tab === "betting" && <BettingSection betting={betting} isMe={isMe} name={player.gamertag} />}
      {tab === "achievements" && (
        <AchievementsPanel xuid={player.xuid} isMe={isMe} pinned={player.showcase.map((s) => s.id)} />
      )}
    </Page>
  );
}

// Your all-time record against this player, plus your latest challenges.
// Lifetime stakes and side bets. Points are moved by the app; cash is only
// what the players agreed, settled between themselves.
function BettingSection({ betting, isMe, name }: { betting: BettingRecord; isMe: boolean; name: string }) {
  const none = (s: BetSide) => s.wins + s.losses === 0;
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
      <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">Betting record</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <BetCard
          title="Points stakes"
          side={betting.points}
          format={formatPoints}
          empty={none(betting.points)}
          emptyText={`${isMe ? "You haven't" : `${name} hasn't`} won or lost a points stake yet.`}
        />
        <BetCard
          title="Cash side bets"
          side={betting.money}
          format={formatBet}
          empty={none(betting.money)}
          emptyText={`${isMe ? "You haven't" : `${name} hasn't`} won or lost a side bet yet.`}
          note="Honor system: settled between players, never through the app."
        >
          <Settlement s={betting.settlement} who={isMe ? "You" : name} />
        </BetCard>
      </div>
    </section>
  );
}

function BetCard(props: {
  title: string;
  side: BetSide;
  format: (n: number) => string;
  empty: boolean;
  emptyText: string;
  note?: string;
  children?: ReactNode;
}) {
  const { side: s, format } = props;
  const signed = (n: number) => (n > 0 ? `+${format(n)}` : n < 0 ? `−${format(-n)}` : format(0));
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-zinc-50 p-4 dark:bg-zinc-900/60">
      <span className="text-sm font-medium">{props.title}</span>
      {props.empty ? (
        <p className="text-sm text-zinc-500">{props.emptyText}</p>
      ) : (
        <>
          <span
            className={`text-2xl font-bold tabular-nums ${
              s.net > 0 ? "text-green-600 dark:text-green-400" : s.net < 0 ? "text-red-600 dark:text-red-400" : ""
            }`}
          >
            {signed(s.net)}
            <span className="ml-1.5 text-xs font-medium text-zinc-500">net</span>
          </span>
          <span className="text-xs text-zinc-500 tabular-nums">
            Won {format(s.won)} in {s.wins} · Lost {format(s.lost)} in {s.losses}
          </span>
        </>
      )}
      {props.children}
      {props.note && <span className="text-xs text-zinc-400">{props.note}</span>}
    </div>
  );
}

// How reliably they pay cash bets they lose (as confirmed by the winners),
// and what's still open either way.
function Settlement({ s, who }: { s: BetSettlement; who: string }) {
  if (s.owed === 0 && s.owedToThem === 0) return null;
  const all = s.owed > 0 && s.paid === s.owed;
  return (
    <div className="flex flex-col gap-1 border-t border-zinc-200 pt-2 text-xs dark:border-zinc-800">
      {s.owed > 0 && (
        <span className={all ? "font-medium text-green-700 dark:text-green-400" : "text-zinc-600 dark:text-zinc-400"}>
          {all ? "✅ " : ""}Paid {s.paid} of {s.owed} bets lost
        </span>
      )}
      {s.owedByThem > 0 && (
        <span className="text-zinc-500">
          {who} still {who === "You" ? "owe" : "owes"} {formatBet(s.owedByThem)} (not yet confirmed)
        </span>
      )}
      {s.owedToThem > 0 && (
        <span className="text-zinc-500">
          {formatBet(s.owedToThem)} owed to {who === "You" ? "you" : who} (not yet confirmed)
        </span>
      )}
    </div>
  );
}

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
