import { Navigate, Outlet } from "react-router";
import { useMe } from "../api/auth";

// Wraps the pages that need a signed-in user (see App.tsx). Signed out, you're
// sent to the home page. This is only for a nicer experience: the server
// checks the session on every request regardless.
export function RequireSignIn({ admin = false }: { admin?: boolean }) {
  const { data: me, isPending } = useMe();
  if (isPending) return <p className="p-6 text-zinc-500">Loading…</p>;
  if (!me || (admin && !me.isAdmin)) return <Navigate to="/" replace />;
  return <Outlet />; // render the page inside
}
