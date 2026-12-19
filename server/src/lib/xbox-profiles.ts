import { clearServiceXboxLiveAuth, getServiceXboxLiveAuth } from "./halo-service-account";
import prisma from "./prisma";

// Xbox profile pictures ("gamerpics"). Xbox's profile service answers for
// any player, so the service account looks everyone up in batches: no need
// for the player's own sign-in. We store the picture's URL (on Xbox's image
// server), never the image itself.

const PROFILE_URL = "https://profile.xboxlive.com/users/batch/profile/settings";
const BATCH = 100; // xuids per request
const STALE_MS = 24 * 60 * 60 * 1000; // refresh each profile about once a day

// Real xuids are numbers; seeded test players ("test-1") are skipped.
const isRealXuid = (xuid: string) => /^\d+$/.test(xuid);

type ProfileResponse = { profileUsers: { id: string; settings: { id: string; value: string }[] }[] };

async function fetchProfiles(xuids: string[], retried = false): Promise<ProfileResponse> {
  const response = await fetch(PROFILE_URL, {
    method: "POST",
    headers: {
      Authorization: await getServiceXboxLiveAuth(),
      "x-xbl-contract-version": "2",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ userIds: xuids, settings: ["GameDisplayPicRaw", "Gamertag"] }),
  });
  if (response.status === 401 && !retried) {
    clearServiceXboxLiveAuth(); // token expired early: make a new one, try once more
    return fetchProfiles(xuids, true);
  }
  if (!response.ok) throw new Error(`Xbox profile lookup failed: ${response.status}`);
  return (await response.json()) as ProfileResponse;
}

// Fetch and save gamerpic + current gamertag for these xuids.
export async function refreshProfiles(xuids: string[]) {
  const real = [...new Set(xuids.filter(isRealXuid))];
  for (let i = 0; i < real.length; i += BATCH) {
    const batch = real.slice(i, i + BATCH);
    const { profileUsers } = await fetchProfiles(batch);
    const now = new Date();
    for (const profile of profileUsers) {
      const setting = (id: string) => profile.settings.find((s) => s.id === id)?.value;
      const pic = setting("GameDisplayPicRaw");
      const gamertag = setting("Gamertag");
      await prisma.user.updateMany({
        where: { xuid: profile.id },
        data: {
          gamerpicUrl: pic ?? null,
          ...(gamertag ? { gamertag } : {}), // also catches gamertag changes
          profileSyncedAt: now,
        },
      });
    }
  }
}

// Refresh everyone not fetched in the last day (or never).
export async function refreshStaleProfiles() {
  const stale = await prisma.user.findMany({
    where: { OR: [{ profileSyncedAt: null }, { profileSyncedAt: { lt: new Date(Date.now() - STALE_MS) } }] },
    select: { xuid: true },
  });
  await refreshProfiles(stale.map((u) => u.xuid));
  return stale.filter((u) => isRealXuid(u.xuid)).length;
}

// Fire-and-forget refresh for one player (sign-in, new placeholder). A failed
// lookup only means no picture yet; the hourly job tries again.
export function refreshProfileInBackground(xuid: string) {
  refreshProfiles([xuid]).catch((error) => console.error("Gamerpic refresh failed:", error));
}
