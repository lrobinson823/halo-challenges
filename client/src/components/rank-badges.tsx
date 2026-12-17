import { careerRankIconUrl } from "../api/medals";
import { csrLabel } from "../lib/ranks";
import type { RankSummary } from "../types";

// Placeholder colours per ranked tier, until we have official tier icons.
const TIER_STYLES: Record<string, string> = {
  Bronze: "bg-amber-800/15 text-amber-800 dark:text-amber-500",
  Silver: "bg-zinc-400/20 text-zinc-600 dark:text-zinc-300",
  Gold: "bg-yellow-400/20 text-yellow-700 dark:text-yellow-400",
  Platinum: "bg-cyan-400/20 text-cyan-700 dark:text-cyan-300",
  Diamond: "bg-sky-500/20 text-sky-700 dark:text-sky-300",
  Onyx: "bg-violet-500/20 text-violet-700 dark:text-violet-300",
};

export function CsrBadge({ ranks }: { ranks: RankSummary | null }) {
  const csr = ranks?.csr;
  const label = csrLabel(csr);
  const title = label
    ? `Ranked Arena: ${label} (CSR ${csr!.value})`
    : csr?.placementLeft
      ? `Ranked Arena: ${csr.placementLeft} placement matches left`
      : "Ranked Arena: unranked";
  const style = label ? TIER_STYLES[csr!.tier] : "bg-zinc-500/10 text-zinc-500";
  return (
    <span title={title} className={`rounded px-1.5 py-0.5 text-xs font-semibold ${style}`}>
      {label ?? "Unranked"}
    </span>
  );
}

export function CareerRankIcon({ ranks, size = 28 }: { ranks: RankSummary | null; size?: number }) {
  const career = ranks?.career;
  if (!career) return null;
  const title = `Career rank ${career.rank}: ${career.name}`;
  return <img src={careerRankIconUrl(career.rank)} alt={title} title={title} width={size} height={size} className="shrink-0" />;
}

// Compact version for lists: career icon + ranked badge.
export function RankBadges({ ranks }: { ranks: RankSummary | null }) {
  return (
    <span className="flex items-center gap-1.5">
      <CareerRankIcon ranks={ranks} size={24} />
      <CsrBadge ranks={ranks} />
    </span>
  );
}
