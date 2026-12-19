import { refreshStaleCareerStats } from "../lib/achievements";

// Every hour: refresh Halo career totals that are more than a day old (up to
// 25 players a round, one at a time) and record any achievements they unlock.
// Spreading it out keeps us well inside Halo's rate limits.

const EVERY_MS = 60 * 60 * 1000;
let running = false;

async function runOnce() {
  if (running) return;
  running = true;
  try {
    const refreshed = await refreshStaleCareerStats();
    if (refreshed > 0) console.log(`Refreshed Halo career stats for ${refreshed} player(s).`);
  } catch (error) {
    console.error("Career stats round failed:", error);
  } finally {
    running = false;
  }
}

export function startCareerStatsJob() {
  setTimeout(runOnce, 40 * 1000);
  setInterval(runOnce, EVERY_MS);
}
