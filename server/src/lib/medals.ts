import type { Medal } from "../generated/prisma/client";
import { getMedalsMetadataFile } from "./halo-api";
import { getServiceHaloAccount } from "./halo-service-account";
import prisma from "./prisma";

// Download Halo's medal catalog and save it. Safe to re-run: existing medals
// are updated, new ones added ("upsert" = insert or update).
export async function syncMedals() {
  const file = await getMedalsMetadataFile(await getServiceHaloAccount());

  // The file stores type/difficulty as indexes into lookup arrays,
  // e.g. difficultyIndex 1 -> file.difficulties[1] -> "heroic".
  const rows = file.medals.map((m) => ({
    nameId: BigInt(m.nameId),
    name: m.name.value,
    description: m.description.value,
    type: file.types[m.typeIndex] ?? "unknown",
    difficulty: file.difficulties[m.difficultyIndex] ?? "unknown",
    spriteIndex: m.spriteIndex,
    sortingWeight: m.sortingWeight,
  }));

  // One transaction: either every medal is saved, or none are.
  await prisma.$transaction(
    rows.map((row) => prisma.medal.upsert({ where: { nameId: row.nameId }, create: row, update: row })),
  );
  return rows.length;
}

// The shape we send to the browser. nameId becomes a plain number: JSON
// can't carry BigInt, and medal ids fit safely in a JS number.
export const toPublicMedal = (m: Medal) => ({
  nameId: Number(m.nameId),
  name: m.name,
  description: m.description,
  type: m.type,
  difficulty: m.difficulty,
  spriteIndex: m.spriteIndex,
});
export type PublicMedal = ReturnType<typeof toPublicMedal>;

export async function listMedals() {
  const medals = await prisma.medal.findMany({ orderBy: [{ type: "asc" }, { sortingWeight: "asc" }] });
  return medals.map(toPublicMedal);
}
