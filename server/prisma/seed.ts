// Adds fake players to your LOCAL database so you can test friends and
// challenges without a second Xbox account. Run: npm run db:seed
//
// Their xuids start with "test-", so they can never collide with a real Xbox
// account, and they can't sign in (sign-in only creates real xuids).
import "dotenv/config";
import prisma from "../src/lib/prisma";

const TEST_PLAYERS = ["Test Rival", "Test Sniper", "Test Grunt"];

async function main() {
  const testUsers = [];
  for (const [i, gamertag] of TEST_PLAYERS.entries()) {
    const xuid = `test-${i + 1}`;
    testUsers.push(await prisma.user.upsert({ where: { xuid }, create: { xuid, gamertag }, update: {} }));
  }
  const [rival, sniper] = testUsers;
  const realUsers = await prisma.user.findMany({ where: { NOT: { xuid: { startsWith: "test-" } } } });

  for (const real of realUsers) {
    // Make "Test Rival" an accepted friend, so there's always someone to
    // challenge. An existing request between them (either direction) is upgraded.
    const pair = {
      OR: [
        { requesterId: rival.id, addresseeId: real.id },
        { requesterId: real.id, addresseeId: rival.id },
      ],
    };
    const existing = await prisma.friendship.findFirst({ where: pair });
    if (existing) {
      if (existing.status !== "accepted") {
        await prisma.friendship.update({ where: { id: existing.id }, data: { status: "accepted", acceptedAt: new Date() } });
      }
    } else {
      await prisma.friendship.create({
        data: { requesterId: rival.id, addresseeId: real.id, status: "accepted", acceptedAt: new Date() },
      });
    }

    // Have "Test Sniper" send a friend request, to try accepting one.
    // Leaves any existing friendship between them alone.
    const sniperPair = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: sniper.id, addresseeId: real.id },
          { requesterId: real.id, addresseeId: sniper.id },
        ],
      },
    });
    if (!sniperPair) await prisma.friendship.create({ data: { requesterId: sniper.id, addresseeId: real.id } });
  }

  console.log(`Seeded test players: ${TEST_PLAYERS.join(", ")}`);
}

main().finally(() => prisma.$disconnect());
