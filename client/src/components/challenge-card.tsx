import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { rematchChallenge, respondToChallenge, type ChallengeResponse } from "../api/challenges";
import { errorMessage } from "../api/client";
import { statusText } from "../lib/challenge-status";
import { buttonStyles } from "../lib/styles";
import type { Challenge } from "../types";
import { formatBet, formatPoints } from "../../../shared/challenge-rules";
import { BetBadge, PointsBadge } from "./bet-notice";
import { MedalIcon } from "./medal-icon";
import { PlayerName } from "./player-name";

// One challenge in the list: what it is, who's playing, and what you can do.
// What the card's link says depends on where the challenge is: still running,
// decided, or one that never started. Pending cards have Accept/Decline instead.
const LINK_LABEL: Record<Challenge["status"], string | null> = {
  pending: null,
  active: "View progress",
  completed: "View results",
  expired: "View results",
  declined: "View details",
  cancelled: "View details",
};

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
        {LINK_LABEL[c.status] && (
          <span className="ml-auto shrink-0 text-sm text-green-700 dark:text-green-400">{LINK_LABEL[c.status]} →</span>
        )}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <PlayerName player={c.challenger} />
        <span className="text-zinc-500">vs</span>
        <PlayerName player={c.opponent} />
        {c.betPoints !== null && <PointsBadge amount={c.betPoints} />}
        {c.betAmount !== null && <BetBadge amount={c.betAmount} />}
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["challenges"] });
      queryClient.invalidateQueries({ queryKey: ["points"] }); // stakes may have moved
      queryClient.invalidateQueries({ queryKey: ["activity"] }); // a forfeit finishes it
    },
  });

  const navigate = useNavigate();
  const rematch = useMutation({
    mutationFn: () => rematchChallenge(c.id),
    onSuccess: ({ id }) => {
      queryClient.invalidateQueries({ queryKey: ["challenges"] });
      queryClient.invalidateQueries({ queryKey: ["points"] }); // your stake is held again
      navigate(`/challenges/${id}`);
    },
  });

  const them = c.iAmChallenger ? c.opponent : c.challenger;
  const askRematch = () => {
    // Same terms again, so a stake or side bet is a fresh agreement: confirm it.
    const terms = [
      c.betPoints !== null && `${formatPoints(c.betPoints)} of your points will be held again.`,
      c.betAmount !== null && `Same ${formatBet(c.betAmount)} cash side bet, settled between you two.`,
    ].filter(Boolean);
    const question = `Send ${them.gamertag} a rematch with the same terms?`;
    if (window.confirm(terms.length ? `${question}\n\n${terms.join("\n\n")}` : question)) rematch.mutate();
  };
  const forfeit = () => {
    // Forfeiting can't be undone, so ask first.
    if (window.confirm(`Forfeit this challenge? ${them.gamertag} will be declared the winner.`)) {
      mutation.mutate("forfeit");
    }
  };

  const accept = () => {
    // Stakes and bets are agreements: make accepting them a conscious step.
    const terms = [
      c.betPoints !== null &&
        `${formatPoints(c.betPoints)} of your points will be held now. The winner gets ${formatPoints(c.betPoints * 2)}.`,
      c.betAmount !== null &&
        `There's a ${formatBet(c.betAmount)} cash side bet: you agree to pay ${them.gamertag} ${formatBet(c.betAmount)} if you lose (and they pay you if you win). Money is settled between you two, never through Halo Challenges.`,
    ].filter(Boolean);
    if (terms.length === 0 || window.confirm(`Accept this challenge?\n\n${terms.join("\n\n")}`)) {
      mutation.mutate("accept");
    }
  };

  let buttons = null;
  if (c.status === "pending" && !c.iAmChallenger) {
    buttons = (
      <>
        <button className={buttonStyles.primary} disabled={mutation.isPending} onClick={accept}>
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
  } else if (c.status === "completed" || c.status === "expired") {
    // A rematch that's still going? Link to it instead of offering another.
    const live = c.rematch && (c.rematch.status === "pending" || c.rematch.status === "active") ? c.rematch : null;
    buttons = live ? (
      <Link to={`/challenges/${live.id}`} className={buttonStyles.secondary}>
        {live.status === "pending" ? "Rematch sent" : "Rematch in progress"} →
      </Link>
    ) : (
      <button className={buttonStyles.secondary} disabled={rematch.isPending} onClick={askRematch}>
        ↻ Rematch
      </button>
    );
  }
  if (!buttons) return null;

  const error = mutation.error ?? rematch.error;
  return (
    <div className="flex items-center gap-2">
      {buttons}
      {error && <span className="text-sm text-red-600">{errorMessage(error)}</span>}
    </div>
  );
}
