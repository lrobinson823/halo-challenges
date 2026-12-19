import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { fetchMedals } from "../api/medals";
import { fetchCareerStats } from "../api/players";
import type { CareerRecord } from "../types";
import { MedalIcon } from "./medal-icon";

// A player's lifetime matchmade stats from Halo's service record: headline
// numbers, combat, results, per-mode stats and medals.

export function CareerStatsPanel({ xuid }: { xuid: string }) {
  const { data, isPending, isError } = useQuery({ queryKey: ["career-stats", xuid], queryFn: () => fetchCareerStats(xuid) });

  return (
    <section className="flex flex-col gap-5 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
      <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">Career stats · all matchmade games</h2>
      {isPending && <p className="text-zinc-500">Reading career totals from Halo…</p>}
      {isError && <p className="text-zinc-500">Couldn't load career stats.</p>}
      {data?.error && <p className="text-sm text-amber-700 dark:text-amber-400">{data.error}</p>}
      {data && !data.record && !isPending && (
        <p className="text-zinc-500">No career stats available. The player's matchmade history may be private.</p>
      )}
      {data?.record && <CareerStats r={data.record} />}
      {data?.fetchedAt && (
        <p className="text-xs text-zinc-500">Updated {new Date(data.fetchedAt).toLocaleString()} · refreshes daily</p>
      )}
    </section>
  );
}

function CareerStats({ r }: { r: CareerRecord }) {
  const c = (k: string) => r.core[k] ?? 0;
  const kd = c("Deaths") ? c("Kills") / c("Deaths") : c("Kills");
  const decided = r.wins + r.losses + r.ties;

  return (
    <>
      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label="K/D" value={kd.toFixed(2)} />
        <Tile label="KDA" value={c("AverageKDA").toFixed(2)} hint="Average per match" />
        <Tile label="Win rate" value={decided ? `${((r.wins / decided) * 100).toFixed(1)}%` : "–"} />
        <Tile label="Accuracy" value={`${c("Accuracy").toFixed(1)}%`} />
        <Tile label="Matches" value={r.matches.toLocaleString()} />
        <Tile label="Time played" value={formatDuration(r.timePlayed)} />
      </div>

      <Group title="Combat">
        <Row label="Kills" value={c("Kills")} />
        <Row label="Deaths" value={c("Deaths")} />
        <Row label="Assists" value={c("Assists")} />
        <Row label="Headshot kills" value={c("HeadshotKills")} />
        <Row label="Melee kills" value={c("MeleeKills")} />
        <Row label="Grenade kills" value={c("GrenadeKills")} />
        <Row label="Power weapon kills" value={c("PowerWeaponKills")} />
        <Row label="Best killing spree" value={c("MaxKillingSpree")} />
        <Row label="Callout assists" value={c("CalloutAssists")} />
        <Row label="Damage dealt" value={c("DamageDealt")} />
        <Row label="Damage taken" value={c("DamageTaken")} />
        <Row label="Shots hit / fired" value={`${c("ShotsHit").toLocaleString()} / ${c("ShotsFired").toLocaleString()}`} />
        <Row label="Vehicles destroyed" value={c("VehicleDestroys")} />
        <Row label="Hijacks" value={c("Hijacks")} />
        <Row label="Betrayals" value={c("Betrayals")} />
        <Row label="Suicides" value={c("Suicides")} />
      </Group>

      <Group title="Results">
        <Row label="Wins" value={r.wins} />
        <Row label="Losses" value={r.losses} />
        <Row label="Ties" value={r.ties} />
        <Row label="Rounds won / lost" value={`${c("RoundsWon").toLocaleString()} / ${c("RoundsLost").toLocaleString()}`} />
        <Row label="Personal score" value={c("PersonalScore")} />
      </Group>

      {Object.entries(MODES).map(([group, { title, fields }]) => {
        const stats = r.modes[group];
        const rows = stats ? fields.filter(([key]) => stats[key] && stats[key] !== "PT0S" && stats[key] !== 0) : [];
        if (rows.length === 0) return null; // never played this mode
        return (
          <Group key={group} title={title}>
            {rows.map(([key, label]) => (
              <Row key={key} label={label} value={typeof stats![key] === "string" ? formatDuration(stats![key] as string) : (stats![key] as number)} />
            ))}
          </Group>
        );
      })}

      <TopMedals medals={r.medals} />
    </>
  );
}

function TopMedals({ medals }: { medals: CareerRecord["medals"] }) {
  const [showAll, setShowAll] = useState(false);
  const { data: catalog } = useQuery({ queryKey: ["medals"], queryFn: fetchMedals, staleTime: Infinity });
  const byId = new Map(catalog?.map((m) => [m.nameId, m]));
  const sorted = [...medals].filter((m) => byId.has(m.nameId)).sort((a, b) => b.count - a.count);
  const shown = showAll ? sorted : sorted.slice(0, 12);
  if (sorted.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">Medals</h3>
        <span className="text-xs text-zinc-500">
          {sorted.length} kinds · {sorted.reduce((n, m) => n + m.count, 0).toLocaleString()} total
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {shown.map((m) => {
          const medal = byId.get(m.nameId)!;
          return (
            <div key={m.nameId} className="flex items-center gap-2 rounded-md bg-zinc-50 p-2 dark:bg-zinc-900" title={medal.description}>
              <MedalIcon spriteIndex={medal.spriteIndex} name={medal.name} size={32} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-xs">{medal.name}</span>
                <span className="text-sm font-semibold tabular-nums">{m.count.toLocaleString()}</span>
              </div>
            </div>
          );
        })}
      </div>
      {sorted.length > 12 && (
        <button onClick={() => setShowAll((s) => !s)} className="self-start text-sm text-green-700 hover:underline dark:text-green-400">
          {showAll ? "Show top 12" : `Show all ${sorted.length} medals`}
        </button>
      )}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col rounded-lg bg-zinc-50 p-3 dark:bg-zinc-900" title={hint}>
      <span className="text-2xl font-bold tabular-nums">{value}</span>
      <span className="text-xs tracking-wide text-zinc-500 uppercase">{label}</span>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <dl className="grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">{children}</dl>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-zinc-100 pb-1 dark:border-zinc-900">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="font-medium tabular-nums">{typeof value === "number" ? Math.round(value).toLocaleString() : value}</dd>
    </div>
  );
}

// "P111DT17H51M53.1S" -> "111d 17h"; short times show minutes.
function formatDuration(iso: string) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(iso);
  if (!m) return iso;
  const [d, h, min, s] = [m[1], m[2], m[3], m[4]].map((x) => Number(x ?? 0));
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${min}m`;
  if (min) return `${min}m ${Math.round(s)}s`;
  return `${Math.round(s)}s`;
}

// Which mode stats to show, in Halo's field names, with readable labels.
const MODES: Record<string, { title: string; fields: [string, string][] }> = {
  CaptureTheFlagStats: {
    title: "Capture the Flag",
    fields: [
      ["FlagCaptures", "Flag captures"],
      ["FlagCaptureAssists", "Capture assists"],
      ["FlagGrabs", "Flag grabs"],
      ["FlagReturns", "Flag returns"],
      ["FlagCarriersKilled", "Flag carriers killed"],
      ["KillsAsFlagCarrier", "Kills as carrier"],
      ["TimeAsFlagCarrier", "Time as carrier"],
    ],
  },
  ZonesStats: {
    title: "Zones (Strongholds, King of the Hill)",
    fields: [
      ["ZoneCaptures", "Zone captures"],
      ["ZoneSecures", "Zone secures"],
      ["ZoneOffensiveKills", "Offensive kills"],
      ["ZoneDefensiveKills", "Defensive kills"],
      ["TotalZoneOccupationTime", "Time in zones"],
    ],
  },
  OddballStats: {
    title: "Oddball",
    fields: [
      ["SkullGrabs", "Skull grabs"],
      ["SkullCarriersKilled", "Skull carriers killed"],
      ["KillsAsSkullCarrier", "Kills as carrier"],
      ["TimeAsSkullCarrier", "Time as carrier"],
      ["LongestTimeAsSkullCarrier", "Longest hold"],
    ],
  },
  StockpileStats: {
    title: "Stockpile",
    fields: [
      ["PowerSeedsDeposited", "Seeds deposited"],
      ["PowerSeedsStolen", "Seeds stolen"],
      ["PowerSeedCarriersKilled", "Seed carriers killed"],
      ["KillsAsPowerSeedCarrier", "Kills as carrier"],
      ["TimeAsPowerSeedCarrier", "Time as carrier"],
    ],
  },
  EliminationStats: {
    title: "Elimination",
    fields: [
      ["Eliminations", "Eliminations"],
      ["EliminationAssists", "Elimination assists"],
      ["AlliesRevived", "Allies revived"],
      ["Executions", "Executions"],
      ["RoundsSurvived", "Rounds survived"],
      ["KillsAsLastPlayerStanding", "Kills as last standing"],
    ],
  },
  ExtractionStats: {
    title: "Extraction",
    fields: [
      ["SuccessfulExtractions", "Successful extractions"],
      ["ExtractionInitiationsCompleted", "Extractions started"],
      ["ExtractionConversionsCompleted", "Conversions"],
      ["ExtractionConversionsDenied", "Conversions denied"],
    ],
  },
  InfectionStats: {
    title: "Infection",
    fields: [
      ["SpartansInfected", "Spartans infected"],
      ["InfectedKilled", "Infected killed"],
      ["AlphasKilled", "Alphas killed"],
      ["RoundsSurvivedAsSpartan", "Rounds survived"],
      ["KillsAsLastSpartanStanding", "Kills as last Spartan"],
    ],
  },
};
