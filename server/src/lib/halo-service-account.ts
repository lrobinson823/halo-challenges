import type { ICachePlugin } from "@azure/msal-node";
import { AutoTokenProvider, HaloInfiniteClient, type TokenPersister } from "halo-infinite-api";
import { config } from "../config";
import type { Prisma } from "../generated/prisma/client";
import { createMsalClient, getXboxIdentity, SCOPES, type XboxIdentity } from "./microsoft";
import prisma from "./prisma";

// The service account is the Xbox account the server uses for Halo API calls
// that aren't on behalf of a signed-in user (ranks, matches, catalogs).
// Everything it needs lives in the service_tokens table, so it survives
// restarts and works on any server.

const MSAL_CACHE = "msal.cache"; // Microsoft token cache (has the refresh token)
const IDENTITY = "service.identity"; // which Xbox account is connected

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

// halo-infinite-api asks a "TokenPersister" to load/save its Xbox and Halo
// tokens by name. This one keeps them in the database.
const dbTokenPersister: TokenPersister = {
  load: (name) => loadValue(name),
  save: (name, token) => saveValue(name, token),
  clear: async (name) => {
    await prisma.serviceToken.deleteMany({ where: { name } });
  },
};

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

const serviceTokenProvider = () => new AutoTokenProvider(getServiceAccessToken, dbTokenPersister);

// A Halo API client that acts as the service account.
export function getServiceHaloClient() {
  return new HaloInfiniteClient(serviceTokenProvider());
}

// The raw Spartan token, for Halo endpoints the library doesn't wrap.
export function getServiceSpartanToken() {
  return serviceTokenProvider().getSpartanToken();
}

// Some Halo services (e.g. career ranks) also need a "clearance": an id for
// the game configuration the account is on. It changes rarely, so we keep it
// in memory for an hour.
let clearance: { xuid: string; id: string; expiresAt: number } | null = null;

async function getClearance(spartanToken: string) {
  const identity = await getServiceAccountIdentity();
  if (!identity) throw new ServiceAccountNotConnectedError();
  if (clearance?.xuid === identity.xuid && clearance.expiresAt > Date.now()) return clearance.id;

  const response = await fetch(
    `https://settings.svc.halowaypoint.com/oban/flight-configurations/titles/hi/audiences/retail/players/xuid(${identity.xuid})/active`,
    { headers: { "x-343-authorization-spartan": spartanToken, Accept: "application/json" } },
  );
  if (!response.ok) throw new Error(`Clearance request failed: ${response.status}`);
  const { FlightConfigurationId } = (await response.json()) as { FlightConfigurationId: string };
  clearance = { xuid: identity.xuid, id: FlightConfigurationId, expiresAt: Date.now() + 60 * 60 * 1000 };
  return clearance.id;
}

// fetch() for Halo endpoints the library doesn't wrap, as the service account.
export async function haloServiceFetch(url: string, options: { clearance?: boolean } = {}) {
  const spartanToken = await getServiceSpartanToken();
  const headers: Record<string, string> = { "x-343-authorization-spartan": spartanToken, Accept: "application/json" };
  if (options.clearance) headers["343-clearance"] = await getClearance(spartanToken);

  const response = await fetch(url, { headers });
  // Error messages include the URL path and status only: never the token.
  if (!response.ok) throw new Error(`Halo request failed: ${response.status} ${new URL(url).pathname}`);
  return response;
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
        { name: { startsWith: "xbox." } },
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
