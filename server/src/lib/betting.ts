import prisma from "./prisma";

// A player's lifetime betting record from finished 1v1s: points stakes (held
// and paid out by the app) and cash side bets (only recorded: the players
// settle up themselves). Draws and expired challenges have no winner, so
// stakes were refunded and side bets called off: they don't count.
//
// "Won" is the loser's share you took (your own stake came back too, but
// that isn't a gain). "Lost" is your share that went to the winner.
export type BetSide = { won: number; lost: number; net: number; wins: number; losses: number };

export async function getBettingRecord(userId: string) {
  const decided = await prisma.challenge.findMany({
    where: {
      status: "completed",
      winnerId: { not: null },
      OR: [{ challengerId: userId }, { opponentId: userId }],
      AND: [{ OR: [{ betPoints: { not: null } }, { betAmount: { not: null } }] }],
    },
    select: { winnerId: true, betPoints: true, betAmount: true, betConfirmedAt: true },
  });
  // Cash bets only: how reliably they pay, and what's still open.
  const cash = decided.filter((c) => c.betAmount);
  const lost = cash.filter((c) => c.winnerId !== userId);
  const won = cash.filter((c) => c.winnerId === userId);
  const unconfirmed = (list: typeof cash) => list.filter((c) => !c.betConfirmedAt);
  const sum = (list: typeof cash) => list.reduce((n, c) => n + (c.betAmount ?? 0), 0);
  const settlement = {
    paid: lost.length - unconfirmed(lost).length, // bets they lost that the winner confirmed
    owed: lost.length, // bets they lost
    owedByThem: sum(unconfirmed(lost)), // dollars not yet confirmed as paid
    owedToThem: sum(unconfirmed(won)), // dollars they haven't confirmed getting
  };
  const tally = (amount: (c: (typeof decided)[number]) => number | null): BetSide => {
    const side = { won: 0, lost: 0, net: 0, wins: 0, losses: 0 };
    for (const c of decided) {
      const a = amount(c);
      if (!a) continue;
      if (c.winnerId === userId) {
        side.won += a;
        side.wins++;
      } else {
        side.lost += a;
        side.losses++;
      }
    }
    side.net = side.won - side.lost;
    return side;
  };
  return { points: tally((c) => c.betPoints), money: tally((c) => c.betAmount), settlement };
}
