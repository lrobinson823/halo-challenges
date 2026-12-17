import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { loginUrl, logout, useMe } from "../api/auth";
import { buttonStyles } from "../lib/styles";

export function SiteHeader() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await logout();
    queryClient.clear(); // forget everything cached for the old user
    navigate("/");
  }

  return (
    <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
      <Link to="/" className="text-lg font-bold tracking-tight">
        Halo Challenges
      </Link>
      <nav className="flex items-center gap-5 text-sm">
        <Link to="/medals" className="hover:underline">
          Medal guide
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
            <Link to={`/players/${me.xuid}`} className="text-zinc-500 hover:underline">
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

