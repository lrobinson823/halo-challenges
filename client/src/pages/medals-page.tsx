import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { fetchMedals } from "../api/medals";
import { MedalIcon } from "../components/medal-icon";
import { DIFFICULTY_STYLES, MEDAL_DIFFICULTIES, MEDAL_TYPES } from "../lib/medal-info";
import { inputStyles } from "../lib/styles";

// The medal guide: every medal, what it takes to earn it, grouped by type.
// Public (no sign-in needed): it shows no personal data.
export default function MedalsPage() {
  const { data: medals, isPending } = useQuery({ queryKey: ["medals"], queryFn: fetchMedals, staleTime: Infinity });
  const [search, setSearch] = useState("");

  // Filtering happens in the browser: all 151 medals are already loaded.
  const needle = search.trim().toLowerCase();
  const shown = (medals ?? []).filter(
    (m) => !needle || m.name.toLowerCase().includes(needle) || m.description.toLowerCase().includes(needle),
  );

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Medal guide</h1>
        <p className="text-zinc-500">Halo awards medals for specific feats in a match. Any medal can be the goal of a challenge.</p>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(MEDAL_DIFFICULTIES).map(([key, d]) => (
          <div key={key} className="flex flex-col gap-1 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
            <span className={`w-fit rounded px-1.5 py-0.5 text-xs font-semibold ${DIFFICULTY_STYLES[key]}`}>{d.label}</span>
            <span className="text-sm text-zinc-500">{d.explain}</span>
          </div>
        ))}
      </section>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name or what it's for (e.g. sniper, flag, spree)"
        className={inputStyles}
      />

      {isPending && <p className="text-zinc-500">Loading medals…</p>}
      {medals?.length === 0 && <p className="text-zinc-500">The medal catalog hasn't been synced yet.</p>}
      {medals && medals.length > 0 && shown.length === 0 && <p className="text-zinc-500">No medals match “{search}”.</p>}

      {Object.entries(MEDAL_TYPES).map(([type, info]) => {
        const group = shown.filter((m) => m.type === type);
        if (group.length === 0) return null;
        return (
          // id lets other pages link straight here, e.g. /medals#spree
          <section key={type} id={type} className="flex scroll-mt-6 flex-col gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                {info.label} <span className="text-sm font-normal text-zinc-500">({group.length})</span>
              </h2>
              <p className="text-sm text-zinc-500">{info.explain}</p>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {group.map((m) => (
                <li key={m.nameId} className="flex items-start gap-3 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
                  <MedalIcon spriteIndex={m.spriteIndex} name={m.name} size={48} />
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{m.name}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${DIFFICULTY_STYLES[m.difficulty] ?? ""}`}>
                        {m.difficulty}
                      </span>
                    </span>
                    <span className="text-sm text-zinc-500">{m.description}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
