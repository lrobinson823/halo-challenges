import { BET_EXPLANATION, formatBet, formatPoints, POINTS_STAKE_EXPLANATION } from "../../../shared/challenge-rules";
import type { Challenge } from "../types";

// The "no money moves through this app" explanation, in one style everywhere.
export function BetExplanation() {
  return <p className="text-xs text-zinc-500">{BET_EXPLANATION}</p>;
}

// Small tag for challenge cards: "$20 bet".
export function BetBadge({ amount }: { amount: number }) {
  return (
    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
      {formatBet(amount)} bet
    </span>
  );
}

// The detail page's bet box. What it says depends on where the challenge is:
// an offer, an agreement in play, a debt to settle, or nothing owed.
export function BetSummary({ challenge: c, meId }: { challenge: Challenge; meId: string }) {
  if (c.betAmount === null) return null;
  const bet = formatBet(c.betAmount);
  const name = (id: string) => (id === meId ? "you" : id === c.challengerId ? c.challenger.gamertag : c.opponent.gamertag);

  let message: string;
  switch (c.status) {
    case "pending":
      message = c.iAmChallenger
        ? `You offered a ${bet} side bet. ${c.opponent.gamertag} agrees to it by accepting.`
        : `${c.challenger.gamertag} offered a ${bet} side bet. Accepting means you agree to it.`;
      break;
    case "active":
      message = `${bet} side bet on this one. The loser pays the winner.`;
      break;
    case "completed":
      if (c.winnerId) {
        const loserId = c.winnerId === c.challengerId ? c.opponentId : c.challengerId;
        const owes = loserId === meId ? "owe" : "owes";
        message = `${capitalize(name(loserId))} ${owes} ${name(c.winnerId)} ${bet}. Settle up between yourselves.`;
      } else {
        message = `It's a draw: nobody owes anything on the ${bet} bet.`;
      }
      break;
    default: // declined, cancelled, expired
      message = `The ${bet} bet is off: this challenge didn't finish with a winner.`;
  }

  return (
    <section className="flex flex-col gap-1 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
      <p className="text-sm font-medium">💵 {message}</p>
      <BetExplanation />
    </section>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------------------
// Points stakes: run by the app, so the messages state what happened.

export function PointsStakeExplanation() {
  return <p className="text-xs text-zinc-500">{POINTS_STAKE_EXPLANATION}</p>;
}

export function PointsBadge({ amount }: { amount: number }) {
  return (
    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
      {formatPoints(amount)} stake
    </span>
  );
}

export function PointsStakeSummary({ challenge: c, meId }: { challenge: Challenge; meId: string }) {
  if (c.betPoints === null) return null;
  const stake = formatPoints(c.betPoints);
  const pot = formatPoints(c.betPoints * 2);
  const name = (id: string) => (id === meId ? "you" : id === c.challengerId ? c.challenger.gamertag : c.opponent.gamertag);

  let message: string;
  switch (c.status) {
    case "pending":
      message = c.iAmChallenger
        ? `You staked ${stake} (held). ${c.opponent.gamertag} puts up ${stake} by accepting.`
        : `${c.challenger.gamertag} staked ${stake}. Accepting holds ${stake} of yours.`;
      break;
    case "active":
      message = `${pot} in the pot. The winner takes it all.`;
      break;
    case "completed":
      message = c.winnerId ? `${capitalize(name(c.winnerId))} won the ${pot} pot.` : `Draw: both stakes were returned.`;
      break;
    case "expired":
      message = `No winner: both stakes were returned.`;
      break;
    default: // declined, cancelled: only the challenger had put points up
      message = `${capitalize(name(c.challengerId))} got the ${stake} stake back.`;
  }

  return (
    <section className="flex flex-col gap-1 rounded-lg border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/40">
      <p className="text-sm font-medium">🎯 {message}</p>
      <PointsStakeExplanation />
    </section>
  );
}
