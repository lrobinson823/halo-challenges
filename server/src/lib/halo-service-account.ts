import type { ICachePlugin } from "@azure/msal-node";
import { config } from "../config";
import type { Prisma } from "../generated/prisma/client";
import type { HaloAccount } from "./halo-api";
import { createMsalClient, SCOPES } from "./microsoft";
import prisma from "./prisma";
import {
  createSpartanTokenSource,
  fetchXboxLiveAuth,
  getXboxIdentity,
  type SpartanToken,
  type XboxIdentity,
  type XboxLiveAuth,
} from "./xbox-auth";

// The service account is the Xbox account the server uses for Halo API calls
// that aren't on behalf of a signed-in user (ranks, matches, catalogs).
// Everything it needs lives in the service_tokens table, so it survives
// restarts and works on any server.

const MSAL_CACHE = "msal.cache"; // Microsoft token cache (has the refresh token)
const IDENTITY = "service.identity"; // which Xbox account is connected
const SPARTAN = "halo.spartanToken"; // current Halo token (renewed every few hours)

export class ServiceAccountNotConnectedError extends Error {
  constructor() {
    super("No service account connected. An admin must connect one on the Admin page.");
  }
}

async function loadValue<T>(name: string): Promise<T | null> {
  const row = await prisma.serviceToken.findUnique({ where: { name } });
  return (row?.value as T) ?? null;
}

async function saveValue(name: string, value: unknown) {
  const json = value as Prisma.InputJsonValue;
  await prisma.serviceToken.upsert({ where: { name }, create: { name, value: json }, update: { value: json } });
}

// MSAL calls these hooks around every token cache read/write, so its cache
// (accounts, access tokens, refresh token) is stored in the database. MSAL
// serializes to a JSON *string*; we store it as a JSON *object*.
const msalCachePlugin: ICachePlugin = {
  async beforeCacheAccess(context) {
    const cache = await loadValue<object | string>(MSAL_CACHE);
    if (cache) context.tokenCache.deserialize(typeof cache === "string" ? cache : JSON.stringify(cache));
  },
  async afterCacheAccess(context) {
    if (context.cacheHasChanged) await saveValue(MSAL_CACHE, JSON.parse(context.tokenCache.serialize()));
  },
};

// A fresh Microsoft access token for the service account. MSAL uses the
// stored refresh token automatically, so nobody has to sign in again.
async function getServiceAccessToken() {
  const msal = createMsalClient(msalCachePlugin);
  const [account] = await msal.getTokenCache().getAllAccounts();
  if (!account) throw new ServiceAccountNotConnectedError();
  const result = await msal.acquireTokenSilent({ account, scopes: SCOPES });
  return result.accessToken;
}

// ONE token source for the whole server (not one per request), so requests
// that need a new token at the same moment share a single fetch.
const spartanTokens = createSpartanTokenSource(getServiceAccessToken, {
  load: () => loadValue<SpartanToken>(SPARTAN),
  save: (token) => saveValue(SPARTAN, token),
  clear: async () => {
    await prisma.serviceToken.deleteMany({ where: { name: SPARTAN } });
  },
});

// Xbox Live authorization for the service account (for profile lookups).
// Kept in memory only: it lasts hours, and re-making it after a restart is cheap.
let xboxLiveAuth: XboxLiveAuth | null = null;
let xboxLiveAuthPending: Promise<XboxLiveAuth> | null = null;
export async function getServiceXboxLiveAuth(): Promise<string> {
  if (xboxLiveAuth && new Date(xboxLiveAuth.expiresAt).getTime() - 60_000 > Date.now()) return xboxLiveAuth.header;
  xboxLiveAuthPending ??= fetchXboxLiveAuth(await getServiceAccessToken()).finally(() => (xboxLiveAuthPending = null));
  xboxLiveAuth = await xboxLiveAuthPending;
  return xboxLiveAuth.header;
}
export const clearServiceXboxLiveAuth = () => void (xboxLiveAuth = null);

// The service account as a HaloAccount: pass it to the functions in halo-api.ts.
export async function getServiceHaloAccount(): Promise<HaloAccount> {
  const identity = await getServiceAccountIdentity();
  if (!identity) throw new ServiceAccountNotConnectedError();
  return { xuid: identity.xuid, getSpartanToken: spartanTokens.getToken, clearSpartanToken: spartanTokens.clear };
}

export function getServiceAccountIdentity() {
  return loadValue<XboxIdentity & { connectedAt: string }>(IDENTITY);
}

// Called from the sign-in callback when an admin connects a service account.
// Replaces whatever account was connected before.
export async function connectServiceAccount(code: string, codeVerifier: string) {
  // Forget the previous account's tokens first, so nothing mixes.
  await prisma.serviceToken.deleteMany({
    where: {
      OR: [
        { name: { in: [MSAL_CACHE, IDENTITY] } },
        { name: { startsWith: "xbox." } }, // left over from the old library
        { name: { startsWith: "halo." } },
      ],
    },
  });

  // The cache plugin saves the resulting tokens (incl. the refresh token).
  const msal = createMsalClient(msalCachePlugin);
  const result = await msal.acquireTokenByCode({ code, codeVerifier, scopes: SCOPES, redirectUri: config.azure.redirectUri });

  const identity = await getXboxIdentity(result.accessToken);
  await saveValue(IDENTITY, { ...identity, connectedAt: new Date().toISOString() });
  return identity;
}
