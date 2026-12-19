import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { isStatKey, STATS } from "../../../shared/challenge-rules";
import { useMe } from "../api/auth";
import { fetchChallenge } from "../api/challenges";
import { BetSummary, PointsStakeSummary } from "../components/bet-notice";
import { ChallengeActions } from "../components/challenge-card";
import { MedalIcon } from "../components/medal-icon";
import { Gamerpic } from "../components/gamerpic";
import { PlayerName } from "../components/player-name";
import { statusText } from "../lib/challenge-status";
import type { Challenge, ChallengeProgress, MatchLine, Player, PlayerProgress, Series } from "../types";

// One challenge with both players' progress bars.
export default function ChallengeDetailPage() {
  const { id = "" } = useParams();
  const { data: me } = useMe();
  const { data, isPending, isError } = useQuery({
    queryKey: ["challenges", id],
    queryFn: () => fetchChallenge(id),
  });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <Link to="/challenges" className="text-sm text-zinc-500 hover:underline">
        ← All challenges
      </Link>
      {/* The first load can take a few seconds: the server is reading new matches from Halo. */}
      {isPending && <p className="text-zinc-500">Checking Halo for new matches…</p>}
      {isError && <p className="text-zinc-500">Challenge not found.</p>}
      {data && me && <ChallengeDetail challenge={data.challenge} progress={data.progress} series={data.series} meId={me.id} />}
    </main>
  );
}

function ChallengeDetail(props: { challenge: Challenge; progress: ChallengeProgress | null; series: Series; meId: string }) {
  const { challenge: c, progress, series, meId } = props;
  const them = c.challengerId === meId ? c.opponent : c.challenger;
  return (
    <>
      <header className="flex items-center gap-4">
        {c.medal && <MedalIcon spriteIndex={c.medal.spriteIndex} name={c.medal.name} size={56} />}
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">{c.description}</h1>
          {c.medal && (
            <p className="text-sm text-zinc-500">
              {c.medal.name}: {c.medal.description}
            </p>
          )}
          <p className="text-sm text-zinc-500">{statusText(c, meId)}</p>
          {c.rematchOfId && (
            <Link to={`/challenges/${c.rematchOfId}`} className="text-sm text-green-700 hover:underline dark:text-green-400">
              ↻ Rematch of an earlier challenge
            </Link>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <PlayerName player={c.challenger} />
        <span className="text-zinc-500">vs</span>
        <PlayerName player={c.opponent} />
      </div>

      {series.played > 0 && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          <Link to={`/players/${them.xuid}`} className="hover:underline">
            Series vs {them.gamertag}:{" "}
            <span className="font-semibold">
              {series.wins > series.losses ? "you lead" : series.losses > series.wins ? "they lead" : "tied"} {series.wins}–
              {series.losses}
              {series.draws > 0 && `–${series.draws}`}
            </span>
          </Link>
        </p>
      )}

      <PointsStakeSummary challenge={c} meId={meId} />
      <BetSummary challenge={c} meId={meId} />

      {c.status === "pending" ? (
        <p className="text-zinc-500">Progress starts counting once {c.opponent.gamertag} accepts.</p>
      ) : progress ? (
        <ProgressSection challenge={c} progress={progress} />
      ) : (
        <p className="text-zinc-500">This challenge never started.</p>
      )}

      <ChallengeActions challenge={c} />
    </>
  );
}

function ProgressSection({ challenge: c, progress }: { challenge: Challenge; progress: ChallengeProgress }) {
  const unit =
    c.metricKind === "medal"
      ? `× ${c.medal?.name ?? "medal"}`
      : isStatKey(c.metricKey)
        ? STATS[c.metricKey].label.toLowerCase()
        : "";
  const leader =
    progress.leaderId === c.challenger.id ? c.challenger : progress.leaderId === c.opponent.id ? c.opponent : null;
  const bothDone = progress.challenger.reachedAt && progress.opponent.reachedAt;
  const when = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "?";

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="font-medium">{c.status === "active" ? "Progress" : "Results"}</h2>
      {progress.syncError && <p className="text-sm text-amber-700 dark:text-amber-400">{progress.syncError}</p>}

      <ProgressBar player={c.challenger} p={progress.challenger} goal={progress.goal} unit={unit} challenge={c} won={leader?.id === c.challenger.id} />
      <ProgressBar player={c.opponent} p={progress.opponent} goal={progress.goal} unit={unit} challenge={c} won={leader?.id === c.opponent.id} />

      {leader && c.status === "active" && (
        <p className="text-sm font-medium text-green-700 dark:text-green-400">
          {leader.gamertag} {c.format === "most_over_matches" ? "has the higher total" : "reached the target first"}. Confirming
          the result: the challenge finishes automatically about 10 minutes after the deciding match, and you'll both get a
          notification.
        </p>
      )}
      {leader && c.status === "completed" && (
        <p className="text-sm font-medium text-green-700 dark:text-green-400">
          {leader.gamertag} won!{" "}
          {c.format === "most_over_matches" ? "Higher total after all matches." : "Reached the target first."}
        </p>
      )}
      {!leader && bothDone && (
        <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
          Both players finished at the same time with the same total: {c.status === "active" ? "it's heading for a draw." : "it's a draw."}
        </p>
      )}
      {c.status === "expired" && (
        <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">Time ran out before anyone won.</p>
      )}

      <p className="text-xs text-zinc-500">
        Counting {c.playlist === "any" ? "all matchmade" : c.playlist} matches from {when(c.acceptedAt)} to {when(c.deadline)}.
        New matches show up a few minutes after they end.
        {c.status === "active" && " No need to wait for the deadline: it ends as soon as someone wins."}
      </p>
    </section>
  );
}

function ProgressBar(props: { player: Player; p: PlayerProgress; goal: number; unit: string; challenge: Challenge; won: boolean }) {
  const { player, p, goal, unit, challenge: c, won } = props;
  const name = player.gamertag;
  const pct = Math.min(100, Math.round((p.value / Math.max(goal, 1)) * 100));
  const label =
    c.format === "most_over_matches"
      ? `${p.value.toLocaleString()} ${unit}`
      : c.format === "single_match"
        ? `Best match: ${p.value.toLocaleString()} / ${goal.toLocaleString()} ${unit}`
        : `${p.value.toLocaleString()} / ${goal.toLocaleString()} ${unit}`;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "es"}`;
  const matches =
    c.format === "most_over_matches"
      ? `${p.matchesCounted} of ${c.matchCount} matches played`
      : `${plural(p.matchesCounted, "match")} counted`;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <Gamerpic url={player.gamerpicUrl} gamertag={name} size={22} />
          {name} {won && <span className="text-green-700 dark:text-green-400">· won 🏆</span>}
        </span>
        <span>{label}</span>
      </div>
      {/* role="progressbar" + aria-value* lets screen readers announce it. */}
      <div
        role="progressbar"
        aria-label={`${name} progress`}
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={Math.min(p.value, goal)}
        className="h-3 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
      >
        <div className={`h-full rounded-full ${p.reachedAt ? "bg-green-500" : "bg-sky-500"}`} style={{ width: `${pct}%` }} />
      </div>
      {/* <details> is the browser's built-in open/close section: no state or
          JavaScript needed, and it works with the keyboard and screen readers. */}
      <details className="group text-xs">
        <summary className="cursor-pointer text-zinc-500 hover:underline">
          {matches} <span className="group-open:hidden">· show</span>
          <span className="hidden group-open:inline">· hide</span>
        </summary>
        <MatchBreakdown lines={p.matches} unit={unit} challenge={c} />
      </details>
    </div>
  );
}

const OUTCOMES: Record<number, string> = { 1: "Tie", 2: "Win", 3: "Loss", 4: "Left early" };

// Every counted match, oldest first, with what it added and the running total.
function MatchBreakdown({ lines, unit, challenge: c }: { lines: MatchLine[]; unit: string; challenge: Challenge }) {
  if (lines.length === 0) {
    return <p className="mt-2 text-zinc-500">No matches counted yet. Only matchmade games started after the challenge began count.</p>;
  }
  const showsTotal = c.format !== "single_match";
  const addedLabel = c.format === "single_match" ? `This match (${unit})` : `Added (${unit})`;
  const time = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead className="text-zinc-500">
          <tr className="border-b border-zinc-200 dark:border-zinc-800">
            <th className="py-1 pr-3 font-normal">#</th>
            <th className="py-1 pr-3 font-normal">Ended</th>
            <th className="py-1 pr-3 font-normal">Result</th>
            <th className="py-1 pr-3 font-normal">K / D / A</th>
            <th className="py-1 pr-3 text-right font-normal">{addedLabel}</th>
            {showsTotal && <th className="py-1 text-right font-normal">Running total</th>}
          </tr>
        </thead>
        <tbody>
          {lines.map((m, i) => (
            <tr
              key={m.matchId}
              className={`border-b border-zinc-100 dark:border-zinc-900 ${m.reachedTarget ? "bg-green-50 font-medium dark:bg-green-950" : ""}`}
            >
              <td className="py-1 pr-3 text-zinc-500">{i + 1}</td>
              <td className="py-1 pr-3">
                {time(m.endTime)} {m.ranked && <span className="text-zinc-500">· Ranked</span>}
              </td>
              <td className="py-1 pr-3">{OUTCOMES[m.outcome] ?? "?"}</td>
              <td className="py-1 pr-3">
                {m.kills} / {m.deaths} / {m.assists}
              </td>
              <td className="py-1 pr-3 text-right">
                {c.format === "single_match" ? m.value : `+${m.value}`}
              </td>
              {showsTotal && (
                <td className="py-1 text-right">
                  {m.total}
                  {m.reachedTarget && <span className="text-green-700 dark:text-green-400"> ✓ target</span>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {c.format === "single_match" && (
        <p className="mt-1 text-zinc-500">Best single match counts, not the total. The highlighted match is the first to hit the target.</p>
      )}
    </div>
  );
}
