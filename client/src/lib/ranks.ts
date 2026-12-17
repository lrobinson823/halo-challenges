import type { RankSummary } from "../types";

// "Diamond 4", "Onyx 1650", or null while unplaced. Halo's SubTier is 0-based.
export function csrLabel(csr: RankSummary["csr"] | undefined) {
  if (!csr?.tier || csr.value < 0) return null;
  if (csr.tier === "Onyx") return `Onyx ${csr.value}`;
  return `${csr.tier} ${csr.subTier + 1}`;
}
