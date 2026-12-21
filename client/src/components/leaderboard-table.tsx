import { Link } from "react-router";
import { formatPoints } from "../../../shared/challenge-rules";
import { useMe } from "../api/auth";
import type { Leaderboard, LeaderboardEntry, LeaderboardKind } from "../types";
import { Gamerpic } from "./gamerpic";

// How each board labels and formats its columns. `main` is the ranked number;
// `extra` is a second column for context (hidden on phones and in compact mode).
type Column = { label: string; show: (e: LeaderboardEntry) => string };
const COLUMNS: Record<LeaderboardKind, { main: Column; extra: Column }> = {
  points: {
    main: { label: "Points", show: (e) => formatPoints(e.value) },
    extra: { label: "1v1 wins", show: (e) => e.wins.toLocaleString() },
  },
  score: {
    main: { label: "Score", show: (e) => e.value.toLocaleString() },
    extra: { label: "Points", show: (e) => formatPoints(e.points) },
  },
  wins: {
    main: { label: "1v1 wins", show: (e) => e.value.toLocaleString() },
    extra: { label: "Points", show: (e) => formatPoints(e.points) },
  },
  month: {
    // Net change this month: show the sign so a dip reads as a dip.
    main: { label: "This month", show: (e) => (e.value > 0 ? "+" : "") + formatPoints(e.value) },
    extra: { label: "Balance", show: (e) => formatPoints(e.points) },
  },
};

// The ranked table, shared by the leaderboard page and the landing page.
// `compact` drops the wins column and tightens spacing for the landing page;
// `linkPlayers={false}` is for sample data, whose players have no profiles.
export function LeaderboardTable(props: { board: Leaderboard; compact?: boolean; linkPlayers?: boolean }) {
  const { board, compact = false, linkPlayers = true } = props;
  const { data: me } = useMe();
  if (board.entries.length === 0) {
    return <p className="py-8 text-center text-sm text-zinc-500">No players here yet.</p>;
  }
  // Your row sits under the table when you're not in the top rows.
  const meBelow = board.me && !board.entries.some((e) => e.xuid === board.me!.xuid) ? board.me : null;
  const cols = COLUMNS[board.by];

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <table className="w-full table-fixed text-sm">
        <thead className="bg-zinc-50 text-left text-xs tracking-wide text-zinc-500 uppercase dark:bg-zinc-900/60">
          <tr>
            <th className="w-14 px-3 py-2.5 font-medium sm:w-16 sm:px-4">Rank</th>
            <th className="px-3 sm:px-4 py-2.5 font-medium">Player</th>
            {/* Wins column: hidden on phones to leave room for names */}
            {!compact && (
              <th className="hidden w-28 px-3 py-2.5 text-right font-medium sm:table-cell sm:px-4">{cols.extra.label}</th>
            )}
            <th className="w-28 px-3 py-2.5 text-right font-medium sm:w-32 sm:px-4">{cols.main.label}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {board.entries.map((e) => (
            <Row key={e.xuid} entry={e} isMe={e.xuid === me?.xuid} compact={compact} link={linkPlayers} cols={cols} />
          ))}
          {meBelow && (
            <>
              <tr aria-hidden>
                <td colSpan={compact ? 3 : 4} className="px-3 sm:px-4 py-1 text-center text-zinc-400">
                  ⋯
                </td>
              </tr>
              <Row entry={meBelow} isMe compact={compact} link={linkPlayers} cols={cols} />
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

const PODIUM = ["🥇", "🥈", "🥉"];

function Row(props: {
  entry: LeaderboardEntry;
  isMe: boolean;
  compact: boolean;
  link: boolean;
  cols: (typeof COLUMNS)[LeaderboardKind];
}) {
  const { entry: e, isMe, compact, link, cols } = props;
  return (
    <tr className={isMe ? "bg-emerald-50 dark:bg-emerald-950/30" : ""}>
      <td className={`px-3 sm:px-4 ${compact ? "py-2" : "py-3"} font-semibold tabular-nums`}>
        {/* Ties share a rank, so two players can both be 🥈. */}
        {e.rank <= 3 && e.value > 0 ? <span title={`#${e.rank}`}>{PODIUM[e.rank - 1]}</span> : `#${e.rank}`}
      </td>
      <td className={`px-3 sm:px-4 ${compact ? "py-2" : "py-3"}`}>
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="shrink-0">
            <Gamerpic url={e.gamerpicUrl} gamertag={e.gamertag} size={compact ? 24 : 32} />
          </span>
          {link ? (
            <Link to={`/players/${e.xuid}`} className="truncate font-medium hover:underline" title={e.gamertag}>
              {e.gamertag}
            </Link>
          ) : (
            <span className="truncate font-medium">{e.gamertag}</span>
          )}
          {isMe && <span className="hidden shrink-0 text-xs sm:inline text-emerald-700 dark:text-emerald-400">(you)</span>}
        </span>
      </td>
      {!compact && (
        <td className="hidden px-3 py-3 text-right whitespace-nowrap text-zinc-500 tabular-nums sm:table-cell sm:px-4">
          {cols.extra.show(e)}
        </td>
      )}
      <td className="px-3 text-right font-semibold whitespace-nowrap text-amber-600 tabular-nums sm:px-4 dark:text-amber-400">
        {cols.main.show(e)}
      </td>
    </tr>
  );
}
