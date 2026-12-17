import type { CareerRank } from "../generated/prisma/client";
import { haloServiceFetch } from "./halo-service-account";
import prisma from "./prisma";

const CATALOG_URL =
  "https://gamecms-hacs.svc.halowaypoint.com/hi/Progression/file/RewardTracks/CareerRanks/careerRank1.json";

// Halo sends text fields in one of two shapes depending on the request:
// a plain string when we send Accept-Language (Node's fetch does this
// automatically), or { value, translations } when we don't (e.g. curl).
type LocalizedText = string | { value: string } | null | undefined;
const text = (t: LocalizedText) => (typeof t === "string" ? t : (t?.value ?? ""));

// Only the fields we use from Halo's (much bigger) catalog file.
type CatalogFile = {
  Ranks: {
    Rank: number;
    RankTitle: LocalizedText;
    RankSubTitle: LocalizedText;
    RankTier: LocalizedText;
    TierType: string;
    XpRequiredForRank: number;
    RankIcon: string;
  }[];
};

// Download the 272-rank career ladder and save it. Safe to re-run.
export async function syncCareerRanks() {
  const file = (await (await haloServiceFetch(CATALOG_URL)).json()) as CatalogFile;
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
