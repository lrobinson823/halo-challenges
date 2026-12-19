import { CryptoProvider } from "@azure/msal-node";
import { Router, type Request, type Response } from "express";
import { config } from "../config";
import { connectServiceAccount } from "../lib/halo-service-account";
import { createMsalClient, SCOPES } from "../lib/microsoft";
import { getXboxIdentity } from "../lib/xbox-auth";
import prisma from "../lib/prisma";
import { createSession, deleteSession, isAdmin } from "../lib/session";
import { refreshProfileInBackground } from "../lib/xbox-profiles";

const router = Router();

const OAUTH_COOKIE = "oauth";

// GET /api/auth/me — who's signed in (user: null if nobody).
router.get("/me", (req: Request, res: Response) => {
  const user = req.user;
  res.json({
    user: user
      ? { id: user.id, xuid: user.xuid, gamertag: user.gamertag, gamerpicUrl: user.gamerpicUrl, isAdmin: isAdmin(user) }
      : null,
  });
});

// GET /api/auth/login — step 1 of sign-in: send the browser to Microsoft.
// ?purpose=service (admins only) connects the server's service account
// instead of signing you in.
router.get("/login", async (req: Request, res: Response) => {
  const purpose = req.query.purpose === "service" ? "service" : "login";
  if (purpose === "service" && !isAdmin(req.user)) {
    res.redirect(config.client.url);
    return;
  }

  const crypto = new CryptoProvider();
  // state: a random value Microsoft sends back unchanged. We check it in the
  // callback so nobody can trick a browser into finishing a sign-in it never
  // started (login CSRF).
  const state = crypto.createNewGuid();
  // PKCE: we keep a secret "verifier" and send Microsoft only its hash. Trading
  // the code for tokens needs the verifier, so a stolen code is useless alone.
  const { verifier, challenge } = await crypto.generatePkceCodes();

  res.cookie(OAUTH_COOKIE, JSON.stringify({ state, verifier, purpose }), {
    httpOnly: true,
    secure: config.server.isProduction,
    sameSite: "lax", // still sent when Microsoft redirects back (a top-level GET)
    path: "/auth", // only sent to the callback
    maxAge: 10 * 60 * 1000, // 10 minutes to finish signing in
  });

  const url = await createMsalClient().getAuthCodeUrl({
    scopes: SCOPES,
    redirectUri: config.azure.redirectUri,
    state,
    codeChallenge: challenge,
    codeChallengeMethod: "S256",
    prompt: "select_account", // let people pick which Microsoft account
  });
  res.redirect(url);
});

// GET /auth/callback — step 2: Microsoft redirects here with ?code=&state=.
// (This one lives at /auth/callback, not /api/..., because that's the
// redirect URI registered in Azure.)
router.get("/callback", async (req: Request, res: Response) => {
  const fail = (reason: string, detail?: unknown) => {
    console.error(`Sign-in failed: ${reason}`, detail ?? "");
    res.redirect(`${config.client.url}/sign-in-error?reason=${reason}`);
  };

  // The user cancelled, or Microsoft rejected the request.
  if (req.query.error) return fail("microsoft", req.query.error_description);

  // Read and immediately delete the one-time state/verifier cookie.
  const saved = req.cookies?.[OAUTH_COOKIE];
  res.clearCookie(OAUTH_COOKIE, { path: "/auth" });
  const { state, verifier, purpose } = saved ? JSON.parse(saved) : ({} as Record<string, string>);

  const code = typeof req.query.code === "string" ? req.query.code : null;
  if (!code || !state || req.query.state !== state) return fail("state");

  // An admin connecting the service account: store its tokens, don't sign in as it.
  if (purpose === "service") {
    if (!isAdmin(req.user)) return fail("state");
    try {
      await connectServiceAccount(code, verifier);
    } catch (error) {
      return fail("service", error);
    }
    res.redirect(`${config.client.url}/admin`);
    return;
  }

  // Trade the one-time code (+ client secret + PKCE verifier) for tokens,
  // then walk the token chain to the player's Xbox identity.
  let identity;
  try {
    const result = await createMsalClient().acquireTokenByCode({
      code,
      scopes: SCOPES,
      redirectUri: config.azure.redirectUri,
      codeVerifier: verifier,
    });
    identity = await getXboxIdentity(result.accessToken);
  } catch (error) {
    return fail("xbox", error);
  }

  // "Upsert": create the user the first time, otherwise update their gamertag
  // (players can change it; the xuid never changes). Signing in also turns a
  // placeholder (created for an admin test challenge) into a real user.
  const user = await prisma.user.upsert({
    where: { xuid: identity.xuid },
    create: { xuid: identity.xuid, gamertag: identity.gamertag },
    update: { gamertag: identity.gamertag, isPlaceholder: false },
  });

  refreshProfileInBackground(user.xuid); // gamerpic: don't make sign-in wait for it
  await createSession(res, user.id);
  res.redirect(config.client.url);
});

// POST /api/auth/logout
router.post("/logout", async (req: Request, res: Response) => {
  await deleteSession(req, res);
  res.status(204).end();
});

export default router;
