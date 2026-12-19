import { settleActiveChallenges } from "../lib/challenge-settlement";

// A timer inside the server: every few minutes, check every active challenge
// and finish the ones that have a result. (Opening a challenge's page also
// checks it right away, so this is the catch-all for nobody looking.)

const EVERY_MS = 3 * 60 * 1000;
let running = false; // if one round is slow, don't start a second on top of it

async function runOnce() {
  if (running) return;
  running = true;
  try {
    const { checked, finished } = await settleActiveChallenges();
    if (finished > 0) console.log(`Settled ${finished} of ${checked} active challenge(s).`);
  } catch (error) {
    console.error("Challenge settlement round failed:", error);
  } finally {
    running = false;
  }
}

export function startSettlementJob() {
  setTimeout(runOnce, 15 * 1000); // shortly after start-up
  setInterval(runOnce, EVERY_MS);
}
