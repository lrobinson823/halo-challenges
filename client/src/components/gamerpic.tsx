import { useState } from "react";

// A player's Xbox profile picture. The image comes straight from Xbox's
// image server, which resizes on request but rejects many sizes (48 and 80
// fail, for example). So we only ask for the sizes Xbox's own apps use and
// let the browser scale down: at least 2x the display size, for sharp screens.
const XBOX_SIZES = [64, 208, 424];
const sourceSize = (size: number) => XBOX_SIZES.find((s) => s >= size * 2) ?? 424;

// No picture yet (or it fails to load) -> a circle with their first letter.
export function Gamerpic({ url, gamertag, size = 32 }: { url: string | null | undefined; gamertag: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size };

  if (!url || failed) {
    return (
      <span
        style={{ ...box, fontSize: size * 0.45 }}
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-200 font-semibold text-zinc-600 uppercase dark:bg-zinc-800 dark:text-zinc-300"
        aria-hidden
      >
        {gamertag.trim().charAt(0) || "?"}
      </span>
    );
  }
  return (
    <img
      src={`${url}&w=${sourceSize(size)}&h=${sourceSize(size)}`}
      alt=""
      style={box}
      className="shrink-0 rounded-full bg-zinc-200 object-cover dark:bg-zinc-800"
      loading="lazy"
      referrerPolicy="no-referrer" // don't tell Xbox which page asked
      onError={() => setFailed(true)}
    />
  );
}
