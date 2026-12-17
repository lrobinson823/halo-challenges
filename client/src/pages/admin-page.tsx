import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { syncCatalogs, fetchAdminStatus } from "../api/admin";
import { loginUrl } from "../api/auth";
import { errorMessage } from "../api/client";
import { buttonStyles } from "../lib/styles";

export default function AdminPage() {
  const queryClient = useQueryClient();
  const { data: status, isPending } = useQuery({ queryKey: ["admin"], queryFn: fetchAdminStatus });
  const sync = useMutation({
    mutationFn: syncCatalogs,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      queryClient.invalidateQueries({ queryKey: ["medals"] });
    },
  });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 p-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      {isPending && <p className="text-zinc-500">Loading…</p>}
      {status && (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="font-medium">Service account</h2>
            <p className="text-sm text-zinc-500">The Xbox account the server uses to call Halo's API (ranks, matches, catalogs).</p>
            {status.serviceAccount ? (
              <p>
                Connected: <strong>{status.serviceAccount.gamertag}</strong>{" "}
                <span className="text-sm text-zinc-500">since {new Date(status.serviceAccount.connectedAt).toLocaleString()}</span>
              </p>
            ) : (
              <p className="text-amber-600">Not connected</p>
            )}
            {/* A full-page redirect to Microsoft, which asks which account to use. */}
            <a href={loginUrl("service")} className={`${buttonStyles.secondary} w-fit`}>
              {status.serviceAccount ? "Switch service account" : "Connect service account"}
            </a>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-medium">Halo catalogs</h2>
            <p className="text-sm text-zinc-500">
              {status.medalCount} medals and {status.careerRankCount} career ranks in the database.
            </p>
            {status.serviceAccount ? (
              <div className="flex items-center gap-3">
                <button className={buttonStyles.primary} disabled={sync.isPending} onClick={() => sync.mutate()}>
                  {sync.isPending ? "Syncing…" : "Sync medals & career ranks"}
                </button>
                {sync.isSuccess && (
                  <span className="text-sm text-green-600">
                    Synced {sync.data.medals} medals, {sync.data.careerRanks} career ranks.
                  </span>
                )}
                {sync.isError && <span className="text-sm text-red-600">{errorMessage(sync.error)}</span>}
              </div>
            ) : (
              <p className="text-sm text-zinc-500">Connect a service account first.</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
