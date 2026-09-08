// Admin auth / session helpers (iron-session + bcryptjs).
// Convention (contract §5): every (admin) action/handler calls requireAdmin().
// Public token endpoints have no auth.
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getIronSession, type SessionOptions, type IronSession } from "iron-session";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  role: "admin";
};

export type SessionData = {
  user?: SessionUser;
};

export const SESSION_COOKIE_NAME = "mm_session";

function sessionOptions(): SessionOptions {
  const password = env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error("SESSION_SECRET must be set and at least 32 characters long");
  }
  return {
    password,
    cookieName: SESSION_COOKIE_NAME,
    cookieOptions: {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    },
  };
}

/** Raw iron-session handle (read/write). Prefer getSessionUser/requireAdmin below. */
export async function getSession(): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getSession();
  return session.user ?? null;
}

/** Redirects to /login when unauthenticated; otherwise returns the admin user. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export type LoginResult = { ok: true; user: SessionUser } | { ok: false; error: string };

/** Verify credentials, set the session cookie, stamp last_login_at. */
export async function login(emailRaw: string, password: string): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) return { ok: false, error: "Email and password are required." };

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return { ok: false, error: "Invalid email or password." };

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return { ok: false, error: "Invalid email or password." };

  const sessionUser: SessionUser = {
    id: user.id,
    email: user.email,
    name: user.name ?? null,
    role: "admin",
  };

  const session = await getSession();
  session.user = sessionUser;
  await session.save();

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  return { ok: true, user: sessionUser };
}

export async function logout(): Promise<void> {
  const session = await getSession();
  session.destroy();
}
