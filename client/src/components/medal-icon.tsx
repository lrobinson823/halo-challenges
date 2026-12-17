import { MEDAL_SHEET_URL } from "../api/medals";

// Shows one medal from Halo's sprite sheet. The sheet is a 16-column grid;
// we display it as a background, scaled so one cell = `size` px, and shift
// it so only the cell at spriteIndex shows through this little box.
const COLUMNS = 16;

export function MedalIcon({ spriteIndex, name, size = 32 }: { spriteIndex: number; name: string; size?: number }) {
  const column = spriteIndex % COLUMNS;
  const row = Math.floor(spriteIndex / COLUMNS);
  return (
    <span
      role="img"
      aria-label={name} // screen readers announce the medal name
      title={name} // hover tooltip
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${MEDAL_SHEET_URL})`,
        backgroundSize: `${COLUMNS * size}px`,
        backgroundPosition: `-${column * size}px -${row * size}px`,
      }}
    />
  );
}
