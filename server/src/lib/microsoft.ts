import * as msal from "@azure/msal-node";
import { RelyingParty, XboxAuthenticationClient } from "halo-infinite-api";
import { config } from "../config";

// Xboxlive.signin: lets us exchange the Microsoft token for Xbox tokens.
// Xboxlive.offline_access: gives a refresh token (the service account needs it).
export const SCOPES = ["Xboxlive.signin", "Xboxlive.offline_access"];

// A "confidential client" is a server app that can keep a secret.
// We create a fresh one per sign-in: MSAL keeps tokens it receives in an
// in-memory cache on the instance, and we don't want every user's tokens
// piling up in one shared object. (The service account passes a cachePlugin
// so its tokens are saved to the database instead.)
export function createMsalClient(cachePlugin?: msal.ICachePlugin) {
  return new msal.ConfidentialClientApplication({
    auth: {
      clientId: config.azure.clientId,
      clientSecret: config.azure.clientSecret,
      // Xbox accounts are personal Microsoft accounts, which sign in at
      // login.live.com rather than the usual work/school authority.
      authority: "https://login.live.com",
      knownAuthorities: ["login.live.com"],
    },
    system: { protocolMode: msal.ProtocolMode.OIDC },
    cache: cachePlugin ? { cachePlugin } : undefined,
  });
}

export type XboxIdentity = { xuid: string; gamertag: string };

// Walks the token chain: Microsoft access token -> Xbox user token -> XSTS
// ticket. The XSTS ticket's "display claims" say who the player is.
export async function getXboxIdentity(accessToken: string): Promise<XboxIdentity> {
  // No token persister: tokens live only on this instance and are thrown
  // away after this request, so users can never see each other's.
  const xbox = new XboxAuthenticationClient(async () => accessToken);
  const ticket = await xbox.getXstsTicket(RelyingParty.Xbox);
  const claims = ticket.DisplayClaims.xui[0];
  if (!claims?.xid || !claims.gtg) throw new Error("Xbox ticket did not include an xuid/gamertag");
  return { xuid: claims.xid, gamertag: claims.gtg };
}
