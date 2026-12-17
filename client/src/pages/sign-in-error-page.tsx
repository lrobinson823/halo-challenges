import { Link, useSearchParams } from "react-router";

const MESSAGES: Record<string, string> = {
  microsoft: "Sign-in was cancelled or rejected by Microsoft.",
  state: "Your sign-in session expired or was invalid. Please try again.",
  service: "Couldn't connect the service account. Check the server log for details.",
  xbox: "We couldn't get an Xbox profile for that Microsoft account. If you've never used Xbox, sign in once (on console, PC, or xbox.com) and try again.",
};

// The server sends people here when sign-in fails: /sign-in-error?reason=...
export default function SignInErrorPage() {
  const [params] = useSearchParams();
  const message = MESSAGES[params.get("reason") ?? ""] ?? "Something went wrong. Please try again.";
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-2xl font-semibold">Sign-in failed</h1>
      <p className="max-w-md text-zinc-500">{message}</p>
      <Link to="/" className="underline">
        Back to home
      </Link>
    </main>
  );
}
