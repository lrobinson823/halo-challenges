// The Halo Challenges logo: the hexagon "versus" mark plus the name.
// The mark is the same file as the favicon (public/favicon.svg), so they
// always match.
export function Logo({ size = 28, withName = true }: { size?: number; withName?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" width={size} height={size} className="shrink-0" />
      {withName && <span className="font-bold tracking-tight">Halo Challenges</span>}
    </span>
  );
}
