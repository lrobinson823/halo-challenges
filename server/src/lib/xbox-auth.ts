// Turning a Microsoft sign-in into the tokens Xbox and Halo accept.
//
// Halo doesn't take a Microsoft token directly. It's a chain of trades, each
// one proving who you are to the next service:
//
//   Microsoft access token  (from MSAL, after "Sign in with Microsoft")
//     -> Xbox user token     (user.auth.xboxlive.com: "this is an Xbox user")
//       -> XSTS ticket       (xsts.auth.xboxlive.com: "...allowed to use service X")
//         -> Spartan token   (Halo's settings service: the key every Halo request carries)
//
// The XSTS step names a "relying party": which service the ticket is for.
// For Xbox itself the ticket also carries the player's xuid and gamertag.

const XBOX_RELYING_PARTY = "http://xboxlive.com";
const HALO_RELYING_PARTY = "https://prod.xsts.halowaypoint.com/";
// Halo's servers expect a game-like User-Agent; these match Halo's own apps.
export const HALO_WAYPOINT_USER_AGENT = "HaloWaypoint/2021112313511900 CFNetwork/1327.0.4 Darwin/21.2.0";
export const HALO_PC_USER_AGENT = "SHIVA-2043073184/6.10021.18539.0 (release; PC)";

type XstsTicket = {
  Token: string;
  NotAfter: string;
  DisplayClaims: { xui: { xid?: string; gtg?: string; uhs: string }[] };
};

async function postJson<T>(url: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body: JSON.stringify(body),
  });
  // Status and URL only: never echo tokens into logs.
  if (!response.ok) throw new Error(`Sign-in step failed: ${response.status} ${url}`);
  return (await response.json()) as T;
}

// Step 1: Microsoft access token -> Xbox user token.
async function getXboxUserToken(microsoftAccessToken: string) {
  const result = await postJson<{ Token: string }>(
    "https://user.auth.xboxlive.com/user/authenticate",
    {
      RelyingParty: "http://auth.xboxlive.com",
      TokenType: "JWT",
      Properties: { AuthMethod: "RPS", SiteName: "user.auth.xboxlive.com", RpsTicket: `d=${microsoftAccessToken}` },
    },
    { "x-xbl-contract-version": "1" },
  );
  return result.Token;
}

// Step 2: Xbox user token -> XSTS ticket for one service.
function getXstsTicket(xboxUserToken: string, relyingParty: string) {
  return postJson<XstsTicket>(
    "https://xsts.auth.xboxlive.com/xsts/authorize",
    { RelyingParty: relyingParty, TokenType: "JWT", Properties: { SandboxId: "RETAIL", UserTokens: [xboxUserToken] } },
    { "x-xbl-contract-version": "1" },
  );
}

// The Authorization header Xbox Live's own services (profiles, gamerpics)
// accept: "XBL3.0 x=<user hash>;<XSTS token>".
export type XboxLiveAuth = { header: string; expiresAt: string };

export async function fetchXboxLiveAuth(microsoftAccessToken: string): Promise<XboxLiveAuth> {
  const ticket = await getXstsTicket(await getXboxUserToken(microsoftAccessToken), XBOX_RELYING_PARTY);
  return { header: `XBL3.0 x=${ticket.DisplayClaims.xui[0].uhs};${ticket.Token}`, expiresAt: ticket.NotAfter };
}

export type XboxIdentity = { xuid: string; gamertag: string };

// Who signed in: the Xbox ticket's "display claims" hold the xuid and gamertag.
export async function getXboxIdentity(microsoftAccessToken: string): Promise<XboxIdentity> {
  const ticket = await getXstsTicket(await getXboxUserToken(microsoftAccessToken), XBOX_RELYING_PARTY);
  const claims = ticket.DisplayClaims.xui[0];
  if (!claims?.xid || !claims.gtg) throw new Error("Xbox ticket did not include an xuid/gamertag");
  return { xuid: claims.xid, gamertag: claims.gtg };
}

export type SpartanToken = { token: string; expiresAt: string }; // ISO time

// All three steps: Microsoft access token -> Halo Spartan token.
async function fetchSpartanToken(microsoftAccessToken: string): Promise<SpartanToken> {
  const xsts = await getXstsTicket(await getXboxUserToken(microsoftAccessToken), HALO_RELYING_PARTY);
  const result = await postJson<{ SpartanToken: string; ExpiresUtc: { ISO8601Date: string } }>(
    "https://settings.svc.halowaypoint.com/spartan-token",
    { Audience: "urn:343:s3:services", MinVersion: "4", Proof: [{ Token: xsts.Token, TokenType: "Xbox_XSTSv3" }] },
    { "User-Agent": HALO_WAYPOINT_USER_AGENT },
  );
  return { token: result.SpartanToken, expiresAt: result.ExpiresUtc.ISO8601Date };
}

// Where one account's Spartan token is kept between requests (and restarts).
export type SpartanTokenStore = {
  load: () => Promise<SpartanToken | null>;
  save: (token: SpartanToken) => Promise<void>;
  clear: () => Promise<void>;
};

const EARLY_REFRESH_MS = 60 * 1000; // renew a minute before it expires, not mid-request

// A Spartan token source for ONE account. Reuses the saved token until it's
// about to expire, then walks the chain again. If several requests need a
// new token at the same moment, they share one fetch (`pending`) instead of
// each starting their own.
export function createSpartanTokenSource(getMicrosoftAccessToken: () => Promise<string>, store: SpartanTokenStore) {
  let pending: Promise<SpartanToken> | null = null;
  const fresh = (t: SpartanToken | null) => t && new Date(t.expiresAt).getTime() - EARLY_REFRESH_MS > Date.now();

  return {
    async getToken(): Promise<string> {
      const saved = await store.load();
      if (fresh(saved)) return saved!.token;
      pending ??= (async () => {
        try {
          const token = await fetchSpartanToken(await getMicrosoftAccessToken());
          await store.save(token);
          return token;
        } finally {
          pending = null;
        }
      })();
      return (await pending).token;
    },
    // Forget the token (e.g. Halo said 401), so the next getToken() makes a new one.
    clear: () => store.clear(),
  };
}
