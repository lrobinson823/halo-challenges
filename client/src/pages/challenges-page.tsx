import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { useMe } from "../api/auth";
import { fetchChallenges } from "../api/challenges";
import { ChallengeCard } from "../components/challenge-card";

export default function ChallengesPage() {
  const { data: me } = useMe();
  const { data: challenges, isPending } = useQuery({ queryKey: ["challenges"], queryFn: fetchChallenges });

  const groups = [
    { title: "Waiting for you", items: challenges?.filter((c) => c.status === "pending" && !c.iAmChallenger) },
    { title: "Sent", items: challenges?.filter((c) => c.status === "pending" && c.iAmChallenger) },
    { title: "Active", items: challenges?.filter((c) => c.status === "active") },
    { title: "Finished", items: challenges?.filter((c) => !["pending", "active"].includes(c.status)) },
  ];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Challenges</h1>
        <Link to="/challenges/new" className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700">
          New challenge
        </Link>
      </div>

      {isPending && <p className="text-zinc-500">Loading…</p>}
      {challenges?.length === 0 && <p className="text-zinc-500">No challenges yet. Pick a friend and send one!</p>}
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
    </main>
  );
}
