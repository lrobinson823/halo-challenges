import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { respondToChallenge, type ChallengeResponse } from "../api/challenges";
import { errorMessage } from "../api/client";
import { statusText } from "../lib/challenge-status";
import { buttonStyles } from "../lib/styles";
import type { Challenge } from "../types";
import { MedalIcon } from "./medal-icon";
import { PlayerName } from "./player-name";

// One challenge in the list: what it is, who's playing, and what you can do.
export function ChallengeCard({ challenge: c, meId }: { challenge: Challenge; meId: string }) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <Link to={`/challenges/${c.id}`} className="group flex items-center gap-3">
        {c.medal && <MedalIcon spriteIndex={c.medal.spriteIndex} name={c.medal.name} size={40} />}
        <div className="flex flex-col">
          <p className="font-medium group-hover:underline">{c.description}</p>
          {c.medal && (
            <p className="text-sm text-zinc-500">
              {c.medal.name}: {c.medal.description}
            </p>
          )}
        </div>
        {c.status !== "pending" && (
          <span className="ml-auto shrink-0 text-sm text-green-700 dark:text-green-400">View progress →</span>
        )}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <PlayerName player={c.challenger} />
        <span className="text-zinc-500">vs</span>
        <PlayerName player={c.opponent} />
        <span className="ml-auto text-xs text-zinc-500">{statusText(c, meId)}</span>
      </div>
      <ChallengeActions challenge={c} />
    </article>
  );
}

// Which buttons you get depends on the status and which side you're on. The
// server enforces the same rules, so hiding a button is only for convenience,
// never the security check.
export function ChallengeActions({ challenge: c }: { challenge: Challenge }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (response: ChallengeResponse) => respondToChallenge(c.id, response),
    // Mark challenge data as out of date, so every page showing it refetches.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["challenges"] }),
  });

  const them = c.iAmChallenger ? c.opponent : c.challenger;
  const forfeit = () => {
    // Forfeiting can't be undone, so ask first.
    if (window.confirm(`Forfeit this challenge? ${them.gamertag} will be declared the winner.`)) {
      mutation.mutate("forfeit");
    }
  };

  let buttons = null;
  if (c.status === "pending" && !c.iAmChallenger) {
    buttons = (
      <>
        <button className={buttonStyles.primary} disabled={mutation.isPending} onClick={() => mutation.mutate("accept")}>
          Accept
        </button>
        <button className={buttonStyles.secondary} disabled={mutation.isPending} onClick={() => mutation.mutate("decline")}>
          Decline
        </button>
      </>
    );
  } else if (c.status === "pending") {
    buttons = (
      <button className={buttonStyles.secondary} disabled={mutation.isPending} onClick={() => mutation.mutate("cancel")}>
        Cancel challenge
      </button>
    );
  } else if (c.status === "active") {
    buttons = (
      <button className={buttonStyles.danger} disabled={mutation.isPending} onClick={forfeit}>
        Forfeit
      </button>
    );
  }
  if (!buttons) return null;

  return (
    <div className="flex items-center gap-2">
      {buttons}
      {mutation.isError && <span className="text-sm text-red-600">{errorMessage(mutation.error)}</span>}
    </div>
  );
}
