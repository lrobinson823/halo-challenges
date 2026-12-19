import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { loginUrl, logout, useMe } from "../api/auth";
import { fetchPoints } from "../api/rotating-challenges";
import { buttonStyles } from "../lib/styles";
import { Gamerpic } from "./gamerpic";
import { NotificationBell } from "./notification-bell";
import { Logo } from "./logo";

export function SiteHeader() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Only ask for points once we know someone is signed in.
  const { data: points } = useQuery({ queryKey: ["points"], queryFn: fetchPoints, enabled: !!me });

  async function signOut() {
    await logout();
    queryClient.clear(); // forget everything cached for the old user
    navigate("/");
  }

  return (
    <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
      <Link to="/" className="text-lg" aria-label="Halo Challenges home">
        <Logo />
      </Link>
      <nav className="flex items-center gap-5 text-sm">
        <Link to="/leaderboard" className="hover:underline">
          Leaderboard
        </Link>
        {me ? (
          <>
            <Link to="/challenges" className="hover:underline">
              Challenges
            </Link>
            <Link to="/friends" className="hover:underline">
              Friends
            </Link>
            {me.isAdmin && (
              <Link to="/admin" className="hover:underline">
                Admin
              </Link>
            )}
            <NotificationBell />
            <Link to="/challenges?tab=daily" className="font-semibold text-amber-600 hover:underline dark:text-amber-400" title="Your points">
              {(points?.balance ?? 0).toLocaleString()} pts
            </Link>
            <Link to={`/players/${me.xuid}`} className="flex items-center gap-2 text-zinc-500 hover:underline">
              <Gamerpic url={me.gamerpicUrl} gamertag={me.gamertag} size={28} />
              {me.gamertag}
            </Link>
            <button onClick={signOut} className={buttonStyles.secondary}>
              Sign out
            </button>
          </>
        ) : (
          // A plain <a>, not <Link>: sign-in leaves the app for Microsoft's page.
          <a href={loginUrl()} className={buttonStyles.primary}>
            Sign in with Xbox
          </a>
        )}
      </nav>
    </header>
  );
}

