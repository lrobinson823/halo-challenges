// Every request we make to Halo Infinite's servers (*.svc.halowaypoint.com).
// Signing in (Microsoft -> Xbox -> Halo token) lives in xbox-auth.ts; this
// file only makes the HTTP calls with the resulting token.
//
// Each function takes a HaloAccount: WHO is asking. Today that's always the
// service account.

import { HALO_PC_USER_AGENT } from "./xbox-auth";

// Who's asking: their Xbox id and their Spartan token source.
export type HaloAccount = {
  xuid: string;
  getSpartanToken: () => Promise<string>;
  clearSpartanToken: () => Promise<void>; // after a 401, so the retry gets a new one
};

const SETTINGS = "https://settings.svc.halowaypoint.com";
const ECONOMY = "https://economy.svc.halowaypoint.com";
const HALOSTATS = "https://halostats.svc.halowaypoint.com";
const SKILL = "https://skill.svc.halowaypoint.com";
const PROFILE = "https://profile.svc.halowaypoint.com";
const CMS = "https://gamecms-hacs.svc.halowaypoint.com/hi"; // Halo's file/image store

// ---------------------------------------------------------------------------
// The basics: the auth header, and the "clearance" some services also need.

export class HaloRequestError extends Error {
  constructor(
    public status: number,
    url: string,
  ) {
    // The URL path and status only: never the token.
    super(`Halo request failed: ${status} ${new URL(url).pathname}`);
  }
}

// One authenticated GET. If Halo answers 401 (token expired or revoked
// early), forget the token and try once more with a fresh one.
async function authedGet(account: HaloAccount, url: string, extraHeaders: Record<string, string> = {}) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      headers: {
        "x-343-authorization-spartan": await account.getSpartanToken(),
        Accept: "application/json",
        "User-Agent": HALO_PC_USER_AGENT,
        ...extraHeaders,
      },
    });
    if (response.status === 401 && attempt === 1) {
      await account.clearSpartanToken();
      continue;
    }
    if (!response.ok) throw new HaloRequestError(response.status, url);
    return response;
  }
}

// Clearance: an id for the game configuration ("flight") the account is on.
// Economy, playlists and some files need it. It changes rarely: keep it per
// account in memory for an hour.
const clearances = new Map<string, { id: string; expiresAt: number }>();

async function getClearance(account: HaloAccount) {
  const cached = clearances.get(account.xuid);
  if (cached && cached.expiresAt > Date.now()) return cached.id;

  const url = `${SETTINGS}/oban/flight-configurations/titles/hi/audiences/retail/players/xuid(${account.xuid})/active`;
  const { FlightConfigurationId } = (await (await authedGet(account, url)).json()) as { FlightConfigurationId: string };
  clearances.set(account.xuid, { id: FlightConfigurationId, expiresAt: Date.now() + 60 * 60 * 1000 });
  return FlightConfigurationId;
}

// GET with this account's credentials (and clearance if asked). Throws
// HaloRequestError unless Halo answers 2xx.
async function haloFetch(account: HaloAccount, url: string, options: { clearance?: boolean } = {}) {
  const headers: Record<string, string> = options.clearance ? { "343-clearance": await getClearance(account) } : {};
  return authedGet(account, url, headers);
}

const json = async <T>(response: Promise<Response>) => (await (await response).json()) as T;

// ---------------------------------------------------------------------------
// Files and images from Halo's content store (gamecms).

// Any file by its path, e.g. "Images/file/career_rank/...png" or
// "Progression/file/RewardTracks/CareerRanks/careerRank1.json".
export function getCmsFile(account: HaloAccount, path: string, options: { clearance?: boolean } = {}) {
  return haloFetch(account, `${CMS}/${path}`, options);
}

export async function getCmsImage(account: HaloAccount, path: string) {
  return Buffer.from(await (await getCmsFile(account, path)).arrayBuffer());
}


// ---------------------------------------------------------------------------
// Career rank.

// Halo sends text fields in one of two shapes depending on the request:
// a plain string when we send Accept-Language (Node's fetch does this
// automatically), or { value, translations } when we don't (e.g. curl).
export type LocalizedText = string | { value: string } | null | undefined;
export const text = (t: LocalizedText) => (typeof t === "string" ? t : (t?.value ?? ""));

// Only the fields we use from Halo's (much bigger) catalog file.
export type CareerRankCatalog = {
  Ranks: {
    Rank: number;
    RankTitle: LocalizedText;
    RankSubTitle: LocalizedText;
    RankTier: LocalizedText;
    TierType: string;
    XpRequiredForRank: number;
    RankIcon: string;
  }[];
};

// The 272-rank ladder (Recruit ... Hero).
export function getCareerRankCatalog(account: HaloAccount) {
  return json<CareerRankCatalog>(getCmsFile(account, "Progression/file/RewardTracks/CareerRanks/careerRank1.json"));
}

export type CareerRankProgress = {
  RewardTracks: { Id: string; Result?: { CurrentProgress?: { Rank: number; PartialProgress: number } } }[];
};

// Career rank for several players in one request: works for ANY players.
// (The per-player endpoint only works for your own account.)
export function getCareerRanks(account: HaloAccount, xuids: string[]) {
  const query = xuids.map((x) => `players=xuid(${x})`).join("&");
  return json<CareerRankProgress>(haloFetch(account, `${ECONOMY}/hi/careerranks/careerRank1?${query}`, { clearance: true }));
}

// ---------------------------------------------------------------------------
// Players.

// An exact gamertag -> the Xbox player (case doesn't matter; no partial search).
export function getUserByGamertag(account: HaloAccount, gamertag: string) {
  // encodeURIComponent: newer gamertags can contain "#" and spaces.
  return json<{ xuid: string; gamertag: string }>(haloFetch(account, `${PROFILE}/users/gt(${encodeURIComponent(gamertag)})`));
}

// ---------------------------------------------------------------------------
// Matches.

export const MatchType = { All: 0, Matchmaking: 1, Custom: 2, Local: 3 } as const;

// One entry in a player's match history (only the fields we use).
export type MatchHistoryEntry = { MatchId: string; MatchInfo: { StartTime: string } };

// A page of a player's history, newest first. `start` skips that many matches.
export async function getPlayerMatches(account: HaloAccount, xuid: string, type: number, count: number, start: number) {
  const query = new URLSearchParams({ count: String(count), start: String(start) });
  if (type !== MatchType.All) query.set("type", String(type));
  const page = await json<{ Results: MatchHistoryEntry[] }>(
    haloFetch(account, `${HALOSTATS}/hi/players/xuid(${xuid})/matches?${query}`),
  );
  return page.Results;
}

// Everything about one finished match (only the fields we use).
export type MatchStats = {
  MatchId: string;
  MatchInfo: { StartTime: string; EndTime: string; Playlist?: { AssetId: string } | null };
  Players: {
    PlayerId: string; // "xuid(123)" for people, "bid(...)" for bots
    LastTeamId: number;
    Outcome: number; // 1 tie, 2 win, 3 loss, 4 did not finish
    PlayerTeamStats: {
      Stats: { CoreStats: Record<string, unknown> & { Medals?: { NameId: number; Count: number }[] } };
    }[];
  }[];
};

// A player's lifetime matchmade totals ("service record"): kills, wins,
// medals and so on, across every matchmade game they've played. Readable
// for any player whose matchmade history is visible.
export type ServiceRecord = {
  Wins: number;
  Losses: number;
  Ties: number;
  MatchesCompleted: number;
  TimePlayed: string; // ISO 8601 duration, e.g. "P3DT4H12M"
  CoreStats: Record<string, unknown> & { Medals?: { NameId: number; Count: number }[] };
};

export function getServiceRecord(account: HaloAccount, xuid: string) {
  return json<ServiceRecord>(haloFetch(account, `${HALOSTATS}/hi/players/xuid(${xuid})/matchmade/servicerecord`));
}

export function getMatchStats(account: HaloAccount, matchId: string) {
  return json<MatchStats>(haloFetch(account, `${HALOSTATS}/hi/matches/${matchId}/stats`));
}

// A matchmaking playlist; HasCsr = it's ranked.
export function getPlaylist(account: HaloAccount, playlistId: string) {
  return json<{ HasCsr: boolean }>(
    getCmsFile(account, `multiplayer/file/playlists/assets/${playlistId}.json`, { clearance: true }),
  );
}

// ---------------------------------------------------------------------------
// Ranked CSR.

export type PlaylistCsr = {
  Id: string; // "xuid(123)"
  Result?: { Current?: { Value: number; Tier: string; SubTier: number; MeasurementMatchesRemaining: number } };
};

// Ranked CSR in one playlist for several players at once (any players).
export async function getPlaylistCsr(account: HaloAccount, playlistId: string, xuids: string[]) {
  const query = new URLSearchParams({ players: xuids.map((x) => `xuid(${x})`).join(",") });
  const result = await json<{ Value: PlaylistCsr[] }>(haloFetch(account, `${SKILL}/hi/playlist/${playlistId}/csrs?${query}`));
  return result.Value;
}

// ---------------------------------------------------------------------------
// Medals.

export type MedalsMetadataFile = {
  types: string[];
  difficulties: string[];
  medals: {
    nameId: number;
    name: { value: string };
    description: { value: string };
    typeIndex: number;
    difficultyIndex: number;
    spriteIndex: number;
    sortingWeight: number;
  }[];
};

// Halo's medal catalog (Killing Spree, Double Kill, ...).
export function getMedalsMetadataFile(account: HaloAccount) {
  return json<MedalsMetadataFile>(getCmsFile(account, "Waypoint/file/medals/metadata.json"));
}
