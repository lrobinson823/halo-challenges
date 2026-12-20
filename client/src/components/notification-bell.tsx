import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { fetchNotifications, markAllNotificationsRead, setNotificationRead } from "../api/notifications";
import type { AppNotification, NotificationType, Notifications } from "../types";

const KEY = ["notifications"];

// The bell in the header: unread badge, plus a dropdown of recent notifications.
export function NotificationBell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Polling: ask the server every minute (and when you come back to the tab).
  // The server settles challenges in the background, so this is how a result
  // shows up without a page reload.
  const { data } = useQuery({ queryKey: KEY, queryFn: fetchNotifications, refetchInterval: 60_000 });
  const unread = data?.unread ?? 0;

  // A new notification means something changed (a challenge, points, a
  // friendship), so refresh those lists too. We track the newest id we've seen to detect "new".
  const newestId = data?.items[0]?.id;
  const seenNewest = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!newestId) return;
    if (seenNewest.current && seenNewest.current !== newestId) {
      queryClient.invalidateQueries({ queryKey: ["points"] });
      queryClient.invalidateQueries({ queryKey: ["challenges"] });
      queryClient.invalidateQueries({ queryKey: ["friends"] });
    }
    seenNewest.current = newestId;
  }, [newestId, queryClient]);

  // Close when clicking outside the panel or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Optimistic update: change the cached list right away so the UI feels
  // instant, then re-fetch from the server to be sure it matches.
  function patchCache(update: (n: AppNotification) => AppNotification) {
    queryClient.setQueryData<Notifications>(KEY, (old) => {
      if (!old) return old;
      const items = old.items.map(update);
      // Recount from the list we have; the refetch below corrects anything beyond it.
      const delta = items.filter((n) => !n.readAt).length - old.items.filter((n) => !n.readAt).length;
      return { items, unread: Math.max(0, old.unread + delta) };
    });
  }

  const toggleRead = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) => setNotificationRead(id, read),
    onMutate: ({ id, read }) =>
      patchCache((n) => (n.id === id ? { ...n, readAt: read ? new Date().toISOString() : null } : n)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  const readAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onMutate: () => patchCache((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  function openNotification(n: AppNotification) {
    if (!n.readAt) toggleRead.mutate({ id: n.id, read: true });
    setOpen(false);
    const to = linkFor(n);
    if (to) navigate(to);
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-md p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <BellIcon />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        // Phones: pinned under the header, full width. Wider: a dropdown under the bell.
        <div className="fixed inset-x-2 top-16 z-50 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[22rem] dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
            <span className="font-semibold">Notifications</span>
            <button
              onClick={() => readAll.mutate()}
              disabled={unread === 0}
              className="text-xs text-emerald-700 hover:underline disabled:text-zinc-400 disabled:no-underline dark:text-emerald-400"
            >
              Mark all read
            </button>
          </div>

          {!data || data.items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-zinc-500">
              No notifications yet. You'll get one for challenges and friend requests.
            </p>
          ) : (
            <ul className="max-h-[26rem] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-900">
              {data.items.map((n) => (
                <li key={n.id} className={`flex items-start gap-2 ${n.readAt ? "" : "bg-emerald-50/60 dark:bg-emerald-950/20"}`}>
                  <button
                    onClick={() => openNotification(n)}
                    className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  >
                    <span className="mt-0.5 text-lg leading-none" aria-hidden>
                      {ICONS[n.type]}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm ${n.readAt ? "text-zinc-700 dark:text-zinc-300" : "font-semibold"}`}>
                        {n.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-zinc-500">{n.body}</span>
                      <span className="mt-1 block text-[11px] text-zinc-400">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                  <button
                    onClick={() => toggleRead.mutate({ id: n.id, read: !n.readAt })}
                    className="mt-3 mr-3 shrink-0 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    title={n.readAt ? "Mark as unread" : "Mark as read"}
                    aria-label={n.readAt ? "Mark as unread" : "Mark as read"}
                  >
                    {/* Filled dot = unread, hollow ring = read */}
                    <span
                      className={`block h-2.5 w-2.5 rounded-full border-2 ${
                        n.readAt ? "border-zinc-400" : "border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400"
                      }`}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// Where clicking a notification goes: the challenge it's about, or Friends.
function linkFor(n: AppNotification) {
  if (n.challengeId) return `/challenges/${n.challengeId}`;
  if (n.type === "friend_request" || n.type === "friend_accepted") return "/friends";
  if (n.type === "achievement_unlocked") return "/me?tab=achievements";
  return null;
}

// Record<NotificationType, …> makes TypeScript insist every type has an icon.
const ICONS: Record<NotificationType, string> = {
  challenge_won: "🏆",
  challenge_forfeited: "🏆",
  challenge_lost: "💀",
  challenge_draw: "🤝",
  challenge_expired: "⏱️",
  challenge_received: "⚔️",
  challenge_accepted: "✅",
  challenge_declined: "🚫",
  challenge_cancelled: "↩️",
  friend_request: "👋",
  friend_accepted: "🤝",
  achievement_unlocked: "🏅",
};

// "5 min ago", "yesterday", … using the browser's built-in formatter.
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
function timeAgo(iso: string) {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
