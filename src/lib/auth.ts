import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";

const COOKIE = "hpcl_session";
// Sessions are short, and absolute — not extended by activity, so a login left
// open always dies on its own. The outlet shares one phone between staff, and a
// session that outlived a shift meant the next person's sheet was filed under
// the previous person's name. Employees get one shift's worth; admin and the
// read-only accountant get a little longer for desk work, but not a workday.
const EMPLOYEE_MAX_AGE = 60 * 60 * 2; // 2 hours
const STAFF_MAX_AGE = 60 * 60 * 3; // 3 hours — admin, manager + accountant

export const sessionMaxAge = (role: Role): number =>
  role === "EMPLOYEE" ? EMPLOYEE_MAX_AGE : STAFF_MAX_AGE;

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(s);
}

export interface SessionUser {
  uid: number;
  role: Role;
  name: string;
  username: string;
}

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 10);
}

export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

export async function createSession(user: SessionUser): Promise<void> {
  const maxAge = sessionMaxAge(user.role);
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(secret());

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/**
 * Who is signed in, checked against the staff list every time: a deactivated
 * account stops working at once instead of when its cookie runs out, and a
 * changed role needs a fresh login. Cached per page render.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  let uid: number;
  let role: unknown;
  try {
    const { payload } = await jwtVerify(token, secret());
    uid = Number(payload.uid);
    role = payload.role;
  } catch {
    return null;
  }
  if (!Number.isInteger(uid)) return null;
  const u = await prisma.user.findUnique({
    where: { id: uid },
    select: { id: true, role: true, name: true, username: true, active: true, archivedAt: true },
  });
  if (!u || !u.active || u.archivedAt || u.role !== role) return null;
  return { uid: u.id, role: u.role, name: u.name, username: u.username };
});

/** Server-component guard: ensures a logged-in user or redirects to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** Where each role lands after login (and when bounced off a page it can't see). */
export function homeFor(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "MANAGER":
      return "/manager";
    case "ACCOUNTANT":
      return "/accounts";
    default:
      return "/employee";
  }
}

/** Server-component guard: ensures an ADMIN or redirects. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect(homeFor(user.role));
  return user;
}

/** Server-component guard for the manager's area. Admins have their own. */
export async function requireManager(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "MANAGER") redirect(homeFor(user.role));
  return user;
}

/** Server-component guard for the accounts area: ACCOUNTANT (or an ADMIN
 *  having a look) — everyone else is sent to their own home. */
export async function requireAccountant(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ACCOUNTANT" && user.role !== "ADMIN") redirect(homeFor(user.role));
  return user;
}
