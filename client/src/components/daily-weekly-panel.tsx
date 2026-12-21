import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "../api/client";
import { claimRotatingChallenge, fetchPoints, fetchRotatingChallenges } from "../api/rotating-challenges";
import { MedalIcon } from "./medal-icon";
import { buttonStyles } from "../lib/styles";
import type { RotatingChallenge, RotatingSet } from "../types";

// The "Daily & Weekly" tab of the Challenges page: finish them in
// matchmaking, then claim points.
export function DailyWeeklyPanel() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["rotating-challenges"],
    queryFn: fetchRotatingChallenges,
  });

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-md text-sm text-zinc-500">
          The same challenges for every player. Only matchmade games played since the last reset count (no customs or
          bots). Finished one? Claim it for points before the set resets.
        </p>
        <PointsSummary />
      </div>

      {/* The first load can take a few seconds: the server is reading your new matches from Halo. */}
      {isPending && <p className="text-zinc-500">Checking Halo for your latest matches…</p>}
      {isError && <p className="text-red-600">Couldn't load challenges.</p>}
      {data?.syncError && <p className="text-sm text-amber-700 dark:text-amber-400">{data.syncError}</p>}
      {data && (
        <>
          <ChallengeSet label="Daily" set={data.daily} />
          <ChallengeSet label="Weekly" set={data.weekly} />
        </>
      )}
    </div>
  );
}

function PointsSummary() {
  const { data } = useQuery({ queryKey: ["points"], queryFn: fetchPoints });
  return (
    <div className="flex flex-col items-end gap-1">
      <span className="text-2xl font-bold">{(data?.balance ?? 0).toLocaleString()} pts</span>
      {data && data.history.length > 0 && (
        <details className="text-right text-xs">
          <summary className="cursor-pointer text-zinc-500 hover:underline">Recent points</summary>
          <ul className="mt-1 flex flex-col gap-0.5">
            {data.history.map((e) => (
              <li key={e.id}>
                <span className={e.amount >= 0 ? "text-green-700 dark:text-green-400" : "text-red-600"}>
                  {e.amount >= 0 ? "+" : ""}
                  {e.amount.toLocaleString()}
                </span>{" "}
                {e.description}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ChallengeSet({ label, set }: { label: string; set: RotatingSet }) {
  const claimed = set.challenges.filter((c) => c.claimedAt).length;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{label}</h2>
        <span className="text-sm text-zinc-500">
          {claimed}/{set.challenges.length} claimed · resets in {timeLeft(set.end)}
        </span>
      </div>
      {set.challenges.map((c) => (
        <ChallengeRow key={c.id} challenge={c} />
      ))}
    </section>
  );
}

const DIFFICULTY_STYLES: Record<RotatingChallenge["difficulty"], string> = {
  easy: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  medium: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  hard: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
};

function ChallengeRow({ challenge: c }: { challenge: RotatingChallenge }) {
  const queryClient = useQueryClient();
  const claim = useMutation({
    mutationFn: () => claimRotatingChallenge(c.id),
    // Both the list (shows "Claimed") and the balance changed: refetch them.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rotating-challenges"] });
      queryClient.invalidateQueries({ queryKey: ["points"] });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
    },
  });
  const pct = Math.round((c.progress / c.target) * 100);

  return (
    <article
      className={`flex items-center gap-4 rounded-lg border p-4 ${
        c.claimedAt ? "border-zinc-200 opacity-60 dark:border-zinc-800" : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      {c.medalSpriteIndex !== null && <MedalIcon spriteIndex={c.medalSpriteIndex} name={c.title} size={40} />}
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{c.title}</span>
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${DIFFICULTY_STYLES[c.difficulty]}`}>
            {c.difficulty}
          </span>
          {c.rankedOnly && <span className="text-xs text-zinc-500">Ranked only</span>}
        </div>
        <div
          role="progressbar"
          aria-label={`${c.title} progress`}
          aria-valuemin={0}
          aria-valuemax={c.target}
          aria-valuenow={c.progress}
          className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
        >
          <div className={`h-full rounded-full ${c.complete ? "bg-green-500" : "bg-sky-500"}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs text-zinc-500">
          {c.progress.toLocaleString()} / {c.target.toLocaleString()}
        </span>
        {claim.isError && <span className="text-sm text-red-600">{errorMessage(claim.error)}</span>}
      </div>
      <div className="flex w-28 shrink-0 flex-col items-end gap-1">
        <span className="font-semibold">{c.points} pts</span>
        {c.claimedAt ? (
          <span className="text-sm text-green-700 dark:text-green-400">Claimed ✓</span>
        ) : (
          <button
            className={buttonStyles.primary}
            disabled={!c.complete || claim.isPending}
            onClick={() => claim.mutate()}
            title={c.complete ? undefined : "Finish the challenge first"}
          >
            {claim.isPending ? "Claiming…" : "Claim"}
          </button>
        )}
      </div>
    </article>
  );
}

// "5h 12m", "3d 4h"
function timeLeft(iso: string) {
  const minutes = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return days > 0 ? `${days}d ${hours}h` : `${hours}h ${minutes % 60}m`;
}
