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
    select: { winnerId: true, betPoints: true, betAmount: true },
  });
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
  return { points: tally((c) => c.betPoints), money: tally((c) => c.betAmount) };
}
