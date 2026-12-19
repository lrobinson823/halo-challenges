import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { fetchPlayer } from "../api/players";
import { CareerRankIcon, CsrBadge } from "../components/rank-badges";
import { csrLabel } from "../lib/ranks";
import { Gamerpic } from "../components/gamerpic";

// A player's profile: career rank and Ranked Arena rank. The URL uses the
// xuid, not the gamertag: gamertags can change, xuids never do.
export default function PlayerPage() {
  const { xuid = "" } = useParams();
  const { data: player, isPending, isError } = useQuery({
    queryKey: ["player", xuid],
    queryFn: () => fetchPlayer(xuid),
  });

  if (isPending) return <Page><p className="text-zinc-500">Loading…</p></Page>;
  if (isError) return <Page><p className="text-zinc-500">Player not found.</p></Page>;

  const career = player.ranks?.career;
  const csr = player.ranks?.csr;
  return (
    <Page>
      <div className="flex items-center gap-4">
        <Gamerpic url={player.gamerpicUrl} gamertag={player.gamertag} size={80} />
        <h1 className="text-3xl font-bold tracking-tight">{player.gamertag}</h1>
      </div>

      <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">Career rank</h2>
        {career ? (
          <div className="flex items-center gap-4">
            <CareerRankIcon ranks={player.ranks} size={72} />
            <div className="flex flex-1 flex-col gap-2">
              <p className="text-lg font-semibold">
                {career.name} <span className="font-normal text-zinc-500">· Rank {career.rank} of 272</span>
              </p>
              {career.xpRequired > 0 && (
                <>
                  {/* XP earned in this rank, out of XP needed */}
                  <div className="h-2 w-full overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full bg-green-600"
                      style={{ width: `${Math.min(100, (career.xp / career.xpRequired) * 100)}%` }}
                    />
                  </div>
                  <p className="text-sm text-zinc-500">
                    {career.xp.toLocaleString()} / {career.xpRequired.toLocaleString()} XP to next rank
                  </p>
                </>
              )}
            </div>
          </div>
        ) : (
          <p className="text-zinc-500">Not available.</p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="text-sm font-medium tracking-wide text-zinc-500 uppercase">Ranked Arena · this season</h2>
        <div className="flex items-center gap-3">
          <CsrBadge ranks={player.ranks} />
          {csrLabel(csr) ? (
            <span className="text-zinc-500">CSR {csr!.value}</span>
          ) : csr?.placementLeft ? (
            <span className="text-zinc-500">{csr.placementLeft} placement matches left</span>
          ) : null}
        </div>
      </section>

      {player.ranks?.fetchedAt && (
        <p className="text-xs text-zinc-500">
          Updated {new Date(player.ranks.fetchedAt).toLocaleString()} · refreshes every 15 minutes
        </p>
      )}
    </Page>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 p-6">{children}</main>;
}
