import { createHash, randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config";
import type { User } from "../generated/prisma/client";
import prisma from "./prisma";

const COOKIE_NAME = "session";
const SESSION_DAYS = 30;

// Lets route handlers use `req.user` with the right type.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

// We store only a hash of the token. If the database ever leaked, the
// hashes couldn't be turned back into working cookies.
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const isAdmin = (user: Pick<User, "xuid"> | undefined) => !!user && config.adminXuids.includes(user.xuid);

// Sign a user in: create a session row and give the browser its cookie.
export async function createSession(res: Response, userId: string) {
  const token = randomBytes(32).toString("base64url"); // 256 random bits: unguessable
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({ data: { id: hashToken(token), userId, expiresAt } });

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true, // JavaScript in the page can't read it (protects against XSS)
    secure: config.server.isProduction, // HTTPS only in production
    sameSite: "lax", // not sent on cross-site form posts (protects against CSRF)
    path: "/",
    expires: expiresAt,
  });
}

export async function deleteSession(req: Request, res: Response) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) await prisma.session.deleteMany({ where: { id: hashToken(token) } });
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

// ---------------------------------------------------------------------------
// Middleware: functions Express runs before a route handler. Each one either
// calls next() to continue, or sends a response to stop the request there.

// Runs on every request: if the session cookie is valid, puts the user on req.user.
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    const session = await prisma.session.findUnique({ where: { id: hashToken(token) }, include: { user: true } });
    if (session && session.expiresAt > new Date()) req.user = session.user;
  }
  next();
}

// For routes that need a signed-in user.
export function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }
  next();
}

// For admin-only routes. 404 rather than 403: non-admins don't learn they exist.
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!isAdmin(req.user)) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  next();
}

// Inside a handler that ran after requireUser, req.user is always set.
// This helper says so to TypeScript.
export function currentUser(req: Request): User {
  if (!req.user) throw new Error("currentUser() used on a route without requireUser");
  return req.user;
}
