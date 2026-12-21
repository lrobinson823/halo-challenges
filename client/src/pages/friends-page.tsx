import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { errorMessage } from "../api/client";
import {
  acceptFriendRequest,
  fetchFriends,
  removeFriendship,
  searchPlayers,
  sendFriendRequest,
} from "../api/friends";
import { ActivityFeed } from "../components/activity-feed";
import { PlayerName } from "../components/player-name";
import { buttonStyles, inputStyles } from "../lib/styles";
import type { Player, SearchResult } from "../types";

export default function FriendsPage() {
  // The search lives in the URL (?q=...), so the back button and refresh work.
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const [draft, setDraft] = useState(query);

  const queryClient = useQueryClient();
  const friends = useQuery({ queryKey: ["friends"], queryFn: fetchFriends });
  const results = useQuery({
    queryKey: ["friends", "search", query],
    queryFn: () => searchPlayers(query),
    enabled: query.length > 0, // only search once there's something to search for
  });

  // Every button here changes friendships, then refreshes the friends data
  // (the list and the search results share the "friends" key prefix).
  const action = useMutation({
    mutationFn: (run: () => Promise<void>) => run(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
    },
  });

  // "See all" on the Challenges page links to #activity. The section only
  // exists once the friends list has loaded, so scroll to it then.
  const { hash } = useLocation();
  const loaded = friends.isSuccess;
  useEffect(() => {
    if (loaded && hash === "#activity") document.getElementById("activity")?.scrollIntoView();
  }, [loaded, hash]);

  function search(e: FormEvent) {
    e.preventDefault(); // stop the browser's own form submit (a full page reload)
    setParams(draft.trim() ? { q: draft.trim() } : {});
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-10 p-6">
      <h1 className="text-2xl font-semibold">Friends</h1>
      {action.isError && <p className="text-sm text-red-600">{errorMessage(action.error)}</p>}

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Find players</h2>
        <form onSubmit={search} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Search by gamertag"
            className={`${inputStyles} flex-1`}
          />
          <button className={buttonStyles.secondary}>Search</button>
        </form>
        {query && results.data && (
          <PlayerList empty={`No players found starting with "${query}". They need to sign in to Halo Challenges first.`}>
            {results.data.map((p) => (
              <PlayerRow key={p.id} player={p}>
                <SearchAction result={p} run={action.mutate} busy={action.isPending} />
              </PlayerRow>
            ))}
          </PlayerList>
        )}
      </section>

      {friends.isPending && <p className="text-zinc-500">Loading…</p>}
      {friends.data && (
        <>
          {friends.data.incoming.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-medium">Friend requests</h2>
              <PlayerList>
                {friends.data.incoming.map((r) => (
                  <PlayerRow key={r.friendshipId} player={r.player}>
                    <button
                      className={buttonStyles.primary}
                      disabled={action.isPending}
                      onClick={() => action.mutate(() => acceptFriendRequest(r.friendshipId))}
                    >
                      Accept
                    </button>
                    <button
                      className={buttonStyles.secondary}
                      disabled={action.isPending}
                      onClick={() => action.mutate(() => removeFriendship(r.friendshipId))}
                    >
                      Decline
                    </button>
                  </PlayerRow>
                ))}
              </PlayerList>
            </section>
          )}

          <section id="activity" className="flex scroll-mt-20 flex-col gap-3">
            <h2 className="font-medium">Friends activity</h2>
            <ActivityFeed />
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-medium">Your friends</h2>
            <PlayerList empty="No friends yet. Search for a player above.">
              {friends.data.friends.map((f) => (
                <PlayerRow key={f.friendshipId} player={f.player}>
                  <Link to={`/players/${f.player.xuid}`} className={buttonStyles.secondary}>
                    Profile
                  </Link>
                  <Link to={`/challenges/new?opponent=${f.player.id}`} className={buttonStyles.primary}>
                    Challenge
                  </Link>
                  <button
                    className={buttonStyles.secondary}
                    disabled={action.isPending}
                    onClick={() => action.mutate(() => removeFriendship(f.friendshipId))}
                  >
                    Remove
                  </button>
                </PlayerRow>
              ))}
            </PlayerList>
          </section>

          {friends.data.outgoing.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-medium">Sent requests</h2>
              <PlayerList>
                {friends.data.outgoing.map((r) => (
                  <PlayerRow key={r.friendshipId} player={r.player}>
                    <button
                      className={buttonStyles.secondary}
                      disabled={action.isPending}
                      onClick={() => action.mutate(() => removeFriendship(r.friendshipId))}
                    >
                      Cancel
                    </button>
                  </PlayerRow>
                ))}
              </PlayerList>
            </section>
          )}
        </>
      )}
    </main>
  );
}

// The right button for a search result, depending on how you're connected.
function SearchAction(props: { result: SearchResult; run: (fn: () => Promise<void>) => void; busy: boolean }) {
  const { result: p, run, busy } = props;
  switch (p.relationship) {
    case "friends":
      return <span className="text-sm text-green-600">Friends</span>;
    case "sent":
      return <span className="text-sm text-zinc-500">Request sent</span>;
    case "received":
      return (
        <button className={buttonStyles.primary} disabled={busy} onClick={() => run(() => acceptFriendRequest(p.friendshipId!))}>
          Accept request
        </button>
      );
    case "none":
      return (
        <button className={buttonStyles.primary} disabled={busy} onClick={() => run(() => sendFriendRequest(p.id))}>
          Add friend
        </button>
      );
  }
}

function PlayerList({ children, empty }: { children: React.ReactNode[]; empty?: string }) {
  if (children.length === 0) return <p className="text-sm text-zinc-500">{empty}</p>;
  return (
    <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {children}
    </ul>
  );
}

function PlayerRow({ player, children }: { player: Player; children: React.ReactNode }) {
  return (
    // flex-wrap: on a phone the buttons drop below the name instead of
    // squeezing it or running off the screen.
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5">
      <PlayerName player={player} />
      <div className="ml-auto flex shrink-0 gap-2">{children}</div>
    </li>
  );
}
