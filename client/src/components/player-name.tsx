import { Link } from "react-router";
import type { Player } from "../types";
import { RankBadges } from "./rank-badges";

// A gamertag (linking to their profile) followed by their rank badges.
export function PlayerName({ player }: { player: Player }) {
  return (
    <span className="flex items-center gap-2">
      <Link to={`/players/${player.xuid}`} className="font-medium hover:underline">
        {player.gamertag}
      </Link>
      <RankBadges ranks={player.ranks} />
    </span>
  );
}
