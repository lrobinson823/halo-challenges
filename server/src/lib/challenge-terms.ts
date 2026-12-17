import { z } from "zod";
import { FORMATS, LIMITS, PLAYLISTS, STATS } from "../../../shared/challenge-rules";
import prisma from "./prisma";

// What a new challenge's terms must look like. Built from the shared rules,
// so the form and this check can't disagree.
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const TermsSchema = z.object({
  format: z.enum(keys(FORMATS)),
  metricKind: z.enum(["stat", "medal"]).nullable(),
  metricKey: z.string().nullable(),
  target: z.number().int().min(LIMITS.target.min).max(LIMITS.target.max).nullable(),
  matchCount: z.number().int().min(LIMITS.matchCount.min).max(LIMITS.matchCount.max).nullable(),
  playlist: z.enum(keys(PLAYLISTS)),
  durationDays: z.number().int().min(LIMITS.durationDays.min).max(LIMITS.durationDays.max),
});

// Checks the terms of a challenge sent by the browser and returns them
// cleaned up (fields the format doesn't use are set to null), or an error
// message to show. Used by every route that creates a challenge.
export async function validateChallengeTerms(body: unknown) {
  const parsed = TermsSchema.safeParse(body);
  if (!parsed.success) return { error: "Some challenge details are missing or out of range." } as const;
  const t = parsed.data;
  const needsMetric = FORMATS[t.format].needsMetric;

  // What to measure: a known stat, or a medal that exists in our catalog.
  if (needsMetric) {
    if (t.metricKind === "stat") {
      if (!t.metricKey || !(t.metricKey in STATS)) return { error: "Pick a stat." } as const;
    } else if (t.metricKind === "medal") {
      const medal =
        t.metricKey && /^\d+$/.test(t.metricKey)
          ? await prisma.medal.findUnique({ where: { nameId: BigInt(t.metricKey) } })
          : null;
      if (!medal) return { error: "That medal doesn't exist." } as const;
    } else {
      return { error: "Pick a stat or a medal." } as const;
    }
  }

  const counted = t.format === "most_over_matches";
  if (counted ? !t.matchCount : !t.target) {
    return { error: counted ? "Pick how many matches." : "Pick a target." } as const;
  }

  return {
    terms: {
      format: t.format,
      metricKind: needsMetric ? t.metricKind : null,
      metricKey: needsMetric ? t.metricKey : null,
      target: counted ? null : t.target,
      matchCount: counted ? t.matchCount : null,
      playlist: t.playlist,
      durationDays: t.durationDays,
    },
  } as const;
}
