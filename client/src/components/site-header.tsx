import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { loginUrl, logout, useMe } from "../api/auth";
import { fetchPoints } from "../api/rotating-challenges";
import { buttonStyles } from "../lib/styles";
import { Gamerpic } from "./gamerpic";
import { Logo } from "./logo";
import { NotificationBell } from "./notification-bell";

// The top bar. Wide screens (lg and up) show every link in one row. Phones
// and tablets keep the logo, bell and points visible and tuck the rest into a
// ☰ menu, so nothing runs off the screen.
export function SiteHeader() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // Only ask for points once we know someone is signed in.
  const { data: points } = useQuery({ queryKey: ["points"], queryFn: fetchPoints, enabled: !!me });

  // Close the menu when the page changes (a link in it was tapped)…
  useEffect(() => setMenuOpen(false), [location.pathname, location.search]);
  // …or on a tap outside it, or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function signOut() {
    await logout();
    queryClient.clear(); // forget everything cached for the old user
    navigate("/");
  }

  const links = [
    { to: "/leaderboard", label: "Leaderboard", show: true },
    { to: "/challenges", label: "Challenges", show: !!me },
    { to: "/friends", label: "Friends", show: !!me },
    { to: "/admin", label: "Admin", show: !!me?.isAdmin },
  ].filter((l) => l.show);

  const pointsLink = me && (
    <Link
      to="/challenges?tab=daily"
      className="font-semibold whitespace-nowrap text-amber-600 hover:underline dark:text-amber-400"
      title="Your points"
    >
      {(points?.balance ?? 0).toLocaleString()} pts
    </Link>
  );

  return (
    <header className="relative border-b border-zinc-200 dark:border-zinc-800" ref={menuRef}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="shrink-0 text-lg" aria-label="Halo Challenges home">
          {/* The name hides on the narrowest phones; the mark always shows. */}
          <span className="hidden min-[360px]:inline">
            <Logo />
          </span>
          <span className="min-[360px]:hidden">
            <Logo withName={false} />
          </span>
        </Link>

        {/* Wide screens: everything in one row */}
        <nav className="hidden items-center gap-5 text-sm lg:flex">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? "font-semibold" : "hover:underline")}>
              {l.label}
            </NavLink>
          ))}
          {me ? (
            <>
              <NotificationBell />
              {pointsLink}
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

        {/* Phones and tablets: the essentials, plus the menu button */}
        <div className="flex items-center gap-3 text-sm lg:hidden">
          {me ? (
            <>
              <NotificationBell />
              {pointsLink}
            </>
          ) : (
            <a href={loginUrl()} className={buttonStyles.primary}>
              Sign in
            </a>
          )}
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-md p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
          >
            <MenuIcon open={menuOpen} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-menu"
          className="absolute inset-x-0 top-full z-40 flex flex-col border-b border-zinc-200 bg-white px-4 pb-4 shadow-lg lg:hidden dark:border-zinc-800 dark:bg-zinc-950"
        >
          {me && (
            <Link
              to={`/players/${me.xuid}`}
              className="flex items-center gap-3 border-b border-zinc-100 py-3 dark:border-zinc-900"
            >
              <Gamerpic url={me.gamerpicUrl} gamertag={me.gamertag} size={36} />
              <span className="flex flex-col">
                <span className="font-semibold">{me.gamertag}</span>
                <span className="text-xs text-zinc-500">View your profile</span>
              </span>
            </Link>
          )}
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `rounded-md px-2 py-3 text-base ${isActive ? "font-semibold text-green-700 dark:text-green-400" : ""}`
              }
            >
              {l.label}
            </NavLink>
          ))}
          {me && (
            <button onClick={signOut} className={`${buttonStyles.secondary} mt-2`}>
              Sign out
            </button>
          )}
        </nav>
      )}
    </header>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </svg>
  );
}
