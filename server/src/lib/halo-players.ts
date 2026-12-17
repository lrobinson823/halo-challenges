import { getServiceHaloClient } from "./halo-service-account";
import prisma from "./prisma";

// Turn an exact gamertag into the Xbox player behind it, or null if there's
// no such player. Halo can only look up exact gamertags (case doesn't
// matter); it can't search for partial names.
export async function lookupGamertag(gamertag: string) {
  try {
    // The library puts the gamertag straight into the URL, so escape it
    // ourselves (newer gamertags can contain "#").
    const user = await getServiceHaloClient().getUser(encodeURIComponent(gamertag));
    return { xuid: user.xuid, gamertag: user.gamertag };
  } catch (error) {
    console.error(`Gamertag lookup failed for "${gamertag}":`, error instanceof Error ? error.message : error);
    return null;
  }
}

// The Halo Challenges user for this Xbox player. If they've never signed in,
// create a placeholder (hidden from search) so a challenge can point at them.
export async function findOrCreatePlayer(player: { xuid: string; gamertag: string }) {
  return prisma.user.upsert({
    where: { xuid: player.xuid },
    create: { xuid: player.xuid, gamertag: player.gamertag, isPlaceholder: true },
    update: {}, // already exists (real or placeholder): leave it as is
  });
}
