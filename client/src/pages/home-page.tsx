import { Link } from "react-router";
import { loginUrl, useMe } from "../api/auth";

export default function HomePage() {
  const { data: me, isPending } = useMe();
  const style = "rounded-md bg-green-600 px-5 py-2.5 font-medium text-white hover:bg-green-700";

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 p-8 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Halo Challenges</h1>
      <p className="text-zinc-500">Challenge your friends. Verified by real match data.</p>
      {isPending ? (
        <div className="h-11" />
      ) : me ? (
        <Link to="/friends" className={style}>
          Find friends to challenge
        </Link>
      ) : (
        <a href={loginUrl()} className={style}>
          Sign in with Xbox
        </a>
      )}
    </main>
  );
}
