import { refreshStaleProfiles } from "../lib/xbox-profiles";

// Every hour, refresh gamerpics/gamertags that are more than a day old.
// Hourly checks keep each round small; the daily staleness rule keeps
// requests to Xbox low.

const EVERY_MS = 60 * 60 * 1000;
let running = false;

async function runOnce() {
  if (running) return;
  running = true;
  try {
    const refreshed = await refreshStaleProfiles();
    if (refreshed > 0) console.log(`Refreshed ${refreshed} Xbox profile(s).`);
  } catch (error) {
    console.error("Profile refresh round failed:", error);
  } finally {
    running = false;
  }
}

export function startProfileRefreshJob() {
  setTimeout(runOnce, 20 * 1000);
  setInterval(runOnce, EVERY_MS);
}
