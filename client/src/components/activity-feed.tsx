import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatPoints } from "../../../shared/challenge-rules";
import { fetchActivity } from "../api/activity";
import { useMe } from "../api/auth";
import { timeAgo } from "../lib/time";
import type { ActivityItem, ActivityPlayer } from "../types";
import { Gamerpic } from "./gamerpic";

// Recent events for you and your friends: finished 1v1s, achievement unlocks,
// daily/weekly claims and new friendships. `limit` keeps it short where it's
// a side box (the Challenges page); the Friends page shows the full list.
export function ActivityFeed({ limit = 30 }: { limit?: number }) {
  const { data: me } = useMe();
  // Every feed shares one cached request for the full list; short feeds show
  // the first few, so opening the Friends page after Challenges is instant.
  const { data: items, isPending, isError } = useQuery({
    queryKey: ["activity"],
    queryFn: () => fetchActivity(30),
    enabled: !!me,
  });

  if (!me || isPending) return <p className="text-sm text-zinc-500">Loading activity…</p>;
  if (isError || !items) return <p className="text-sm text-red-600">Couldn't load activity.</p>;
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700">
        Nothing yet. Finished 1v1s, achievements and claims from you and your friends show up here.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
      {items.slice(0, limit).map((item) => (
        <Row key={item.id} item={item} myXuid={me.xuid} />
      ))}
    </ul>
  );
}

function Row({ item, myXuid }: { item: ActivityItem; myXuid: string }) {
  // A player's name: "You" for the viewer, linked to their profile otherwise.
  // `start` capitalizes "You" at the start of a sentence.
  const name = (p: ActivityPlayer, start = true) =>
    p.xuid === myXuid ? (
      <strong>{start ? "You" : "you"}</strong>
    ) : (
      <Link to={`/players/${p.xuid}`} className="font-semibold hover:underline">
        {p.gamertag}
      </Link>
    );

  const { icon, actor, text, detail, link } = describe(item, name, myXuid);
  return (
    <li className="flex items-start gap-3 px-4 py-3 text-sm">
      <span className="relative mt-0.5 shrink-0">
        <Gamerpic url={actor.gamerpicUrl} gamertag={actor.gamertag} size={32} />
        <span aria-hidden className="absolute -right-1.5 -bottom-1.5 text-base leading-none">
          {icon}
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-zinc-800 dark:text-zinc-200">{text}</p>
        {detail && <p className="truncate text-xs text-zinc-500">{detail}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <time dateTime={item.at} title={new Date(item.at).toLocaleString()} className="text-xs text-zinc-500">
          {timeAgo(item.at)}
        </time>
        {link && (
          <Link to={link} className="text-xs font-medium text-green-700 hover:underline dark:text-green-400">
            View →
          </Link>
        )}
      </div>
    </li>
  );
}

type Name = (p: ActivityPlayer, start?: boolean) => ReactNode;

function describe(item: ActivityItem, name: Name, myXuid: string) {
  const link = item.kind === "duel" && item.challengeId ? `/challenges/${item.challengeId}` : null;
  switch (item.kind) {
    case "duel": {
      const [a, b] = item.players;
      // The winner takes both stakes.
      const pot = item.stakePoints ? ` · took the ${formatPoints(item.stakePoints * 2)} pot` : "";
      if (item.result === "win")
        return { icon: "🏆", actor: a, text: <>{name(a)} beat {name(b, false)}</>, detail: item.description + pot, link };
      if (item.result === "forfeit")
        return {
          icon: "🏳️",
          actor: a,
          text: <>{name(b)} forfeited to {name(a, false)}</>,
          detail: item.description + pot,
          link,
        };
      if (item.result === "draw")
        return { icon: "🤝", actor: a, text: <>{name(a)} and {name(b, false)} drew</>, detail: item.description, link };
      return {
        icon: "⏱️",
        actor: a,
        text: <>Time ran out on {name(a, false)} vs {name(b, false)}</>,
        detail: item.description,
        link,
      };
    }
    case "achievement": {
      const { achievement: a, count } = item;
      return {
        icon: a.icon,
        actor: item.player,
        text: (
          <>
            {name(item.player)} unlocked{" "}
            <Link to={`/players/${item.player.xuid}?tab=achievements`} className="font-semibold hover:underline">
              {a.name} · {a.tierName}
            </Link>
          </>
        ),
        detail: count > 1 ? `and ${count - 1} more achievement ${count - 1 === 1 ? "tier" : "tiers"}` : null,
        link,
      };
    }
    case "claims": {
      const set = item.period === "daily" ? "dailies" : "weeklies";
      const full = item.count >= item.size;
      return {
        icon: full ? "🎯" : "📋",
        actor: item.player,
        text: full ? (
          <>
            {name(item.player)} cleared all {item.size} {set}
          </>
        ) : (
          <>
            {name(item.player)} claimed {item.count} of {item.size} {set}
          </>
        ),
        detail: `+${formatPoints(item.points)}`,
        link,
      };
    }
    case "friends": {
      // Put the viewer first: "You and X", never "X and you".
      const [a, b] = item.players[1].xuid === myXuid ? [item.players[1], item.players[0]] : item.players;
      return { icon: "🤝", actor: a, text: <>{name(a)} and {name(b, false)} are now friends</>, detail: null, link };
    }
  }
}
