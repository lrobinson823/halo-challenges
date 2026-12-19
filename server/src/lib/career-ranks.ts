import type { CareerRank } from "../generated/prisma/client";
import { getCareerRankCatalog, text } from "./halo-api";
import { getServiceHaloAccount } from "./halo-service-account";
import prisma from "./prisma";

// Download the 272-rank career ladder and save it. Safe to re-run.
export async function syncCareerRanks() {
  const file = await getCareerRankCatalog(await getServiceHaloAccount());
  const rows = file.Ranks.map((r) => ({
    rank: r.Rank,
    title: text(r.RankTitle),
    subtitle: text(r.RankSubTitle),
    tier: text(r.RankTier),
    tierType: r.TierType,
    xpRequired: r.XpRequiredForRank,
    iconPath: r.RankIcon,
  }));
  await prisma.$transaction(
    rows.map((row) => prisma.careerRank.upsert({ where: { rank: row.rank }, create: row, update: row })),
  );
  return rows.length;
}

// "General Platinum 2", "Hero", "Recruit"
export const careerRankName = (r: Pick<CareerRank, "title" | "subtitle" | "tier">) =>
  [r.title, r.subtitle, r.tier].filter(Boolean).join(" ");
