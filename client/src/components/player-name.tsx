import { Link } from "react-router";
import type { Player } from "../types";
import { Gamerpic } from "./gamerpic";
import { RankBadges } from "./rank-badges";

// Gamerpic + gamertag (linking to their profile), followed by their rank badges.
export function PlayerName({ player }: { player: Player }) {
  return (
    <span className="flex items-center gap-2">
      <Link to={`/players/${player.xuid}`} className="flex items-center gap-2 font-medium whitespace-nowrap hover:underline">
        <Gamerpic url={player.gamerpicUrl} gamertag={player.gamertag} size={24} />
        {player.gamertag}
      </Link>
      <RankBadges ranks={player.ranks} />
    </span>
  );
}
