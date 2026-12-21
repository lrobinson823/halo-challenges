import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { useMe } from "../api/auth";
import { fetchChallenges } from "../api/challenges";
import { ChallengeCard } from "../components/challenge-card";
import { DailyWeeklyPanel } from "../components/daily-weekly-panel";
import { ActivityFeed } from "../components/activity-feed";

const TABS = { "1v1": "1v1", daily: "Daily & Weekly" } as const;
type Tab = keyof typeof TABS;

// One page, two tabs. The tab lives in the URL (?tab=daily) so it survives a
// reload, can be linked to, and works with the Back button.
export default function ChallengesPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "daily" ? "daily" : "1v1";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Challenges</h1>
        {tab === "1v1" && (
          <Link to="/challenges/new" className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700">
            New 1v1
          </Link>
        )}
      </div>

      {/* role="tablist"/"tab" + aria-selected tell screen readers these are tabs. */}
      <div role="tablist" className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setParams(t === "1v1" ? {} : { tab: t })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === t
                ? "border-green-600 text-zinc-900 dark:text-zinc-100"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            {TABS[t]}
          </button>
        ))}
      </div>

      {tab === "1v1" ? <OneVsOneList /> : <DailyWeeklyPanel />}
    </main>
  );
}

function OneVsOneList() {
  const { data: me } = useMe();
  const { data: challenges, isPending } = useQuery({ queryKey: ["challenges"], queryFn: fetchChallenges });

  const groups = [
    { title: "Waiting for you", items: challenges?.filter((c) => c.status === "pending" && !c.iAmChallenger) },
    { title: "Sent", items: challenges?.filter((c) => c.status === "pending" && c.iAmChallenger) },
    { title: "Active", items: challenges?.filter((c) => c.status === "active") },
    { title: "Finished", items: challenges?.filter((c) => !["pending", "active"].includes(c.status)) },
  ];

  return (
    <div className="flex flex-col gap-8">
      {isPending && <p className="text-zinc-500">Loading…</p>}
      {challenges?.length === 0 && <p className="text-zinc-500">No 1v1s yet. Pick a friend and send one!</p>}
      {me &&
        groups
          .filter((g) => g.items && g.items.length > 0)
          .map((g) => (
            <section key={g.title} className="flex flex-col gap-3">
              <h2 className="font-medium">{g.title}</h2>
              {g.items!.map((c) => (
                <ChallengeCard key={c.id} challenge={c} meId={me.id} />
              ))}
            </section>
          ))}
      {me && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-medium">Recent activity</h2>
            <Link to="/friends#activity" className="text-sm text-green-700 hover:underline dark:text-green-400">
              See all →
            </Link>
          </div>
          <ActivityFeed limit={5} />
        </section>
      )}
    </div>
  );
}
