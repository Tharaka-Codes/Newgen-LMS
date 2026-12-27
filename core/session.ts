import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { connectDB, toObjectId } from "./db";
import { getEnv, isProduction } from "./env";
import { digestToken, generateOpaqueToken } from "./password";
import { Session, User, type ISession } from "@/modules/users/models";

export const SESSION_COOKIE_NAME = "newgen_session";

export function parseDeviceLabel(userAgent: string | null): string {
  if (!userAgent) return "Web browser";
  const ua = userAgent.toLowerCase();
  const os = ua.includes("iphone") || ua.includes("ipad")
    ? "iOS"
    : ua.includes("android")
    ? "Android"
    : ua.includes("mac os")
    ? "macOS"
    : ua.includes("windows")
    ? "Windows"
    : ua.includes("linux")
    ? "Linux"
    : "Device";
  const browser = ua.includes("edg/")
    ? "Edge"
    : ua.includes("chrome/")
    ? "Chrome"
    : ua.includes("firefox/")
    ? "Firefox"
    : ua.includes("safari/")
    ? "Safari"
    : "Browser";
  return `${browser} on ${os}`;
}

export async function createSession(options: {
  userId: string;
  activeOrganizationId?: string | null;
  activeCenterId?: string | null;
  userAgent?: string | null;
}): Promise<{ rawToken: string; session: ISession }> {
  await connectDB();
  const env = getEnv();
  const rawToken = generateOpaqueToken(32);
  const tokenDigest = digestToken(rawToken);
  const now = new Date();
  const idleExpiresAt = new Date(now.getTime() + env.SESSION_IDLE_MINUTES * 60_000);
  const expiresAt = new Date(now.getTime() + env.SESSION_ABSOLUTE_HOURS * 3_600_000);

  const session = await Session.create({
    userId: toObjectId(options.userId),
    tokenDigest,
    activeOrganizationId: options.activeOrganizationId
      ? toObjectId(options.activeOrganizationId)
      : null,
    activeCenterId: options.activeCenterId ? toObjectId(options.activeCenterId) : null,
    deviceLabel: parseDeviceLabel(options.userAgent ?? null),
    lastSeenAt: now,
    idleExpiresAt,
    expiresAt,
    lastAuthAt: now,
  });

  return { rawToken, session: session.toObject() };
}

export function attachSessionCookie(response: NextResponse, rawToken: string): void {
  const env = getEnv();
  response.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: env.SESSION_ABSOLUTE_HOURS * 3600,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getRawSessionTokenFromCookies(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function loadActiveSession(rawToken: string | null, renew = true) {
  if (!rawToken || rawToken.length < 20) return null;
  await connectDB();
  const tokenDigest = digestToken(rawToken);
  const now = new Date();

  const session = await Session.findOne({
    tokenDigest,
    revokedAt: null,
    expiresAt: { $gt: now },
    idleExpiresAt: { $gt: now },
  }).lean();

  if (!session) return null;

  const user = await User.findById(session.userId).lean();
  if (!user || user.status === "blocked") {
    return null;
  }

  // Sliding idle expiry update (throttle writes to > 60s)
  if (renew && now.getTime() - session.lastSeenAt.getTime() > 60_000) {
    const env = getEnv();
    const nextIdle = new Date(now.getTime() + env.SESSION_IDLE_MINUTES * 60_000);
    await Session.updateOne(
      { _id: session._id },
      { $set: { lastSeenAt: now, idleExpiresAt: nextIdle } }
    );
  }

  return { session, user };
}

export async function revokeSessionById(sessionId: string, userId: string): Promise<boolean> {
  await connectDB();
  const res = await Session.updateOne(
    { _id: toObjectId(sessionId), userId: toObjectId(userId), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  return res.modifiedCount > 0;
}

export async function revokeOtherSessions(currentSessionId: string, userId: string): Promise<number> {
  await connectDB();
  const res = await Session.updateMany(
    {
      _id: { $ne: toObjectId(currentSessionId) },
      userId: toObjectId(userId),
      revokedAt: null,
    },
    { $set: { revokedAt: new Date() } }
  );
  return res.modifiedCount;
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await connectDB();
  await Session.updateMany(
    { userId: toObjectId(userId), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}
