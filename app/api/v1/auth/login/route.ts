import { connectDB } from "@/core/db";
import { getEnv } from "@/core/env";
import { createRequestId, forbidden, unauthorized } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { getClientIp } from "@/core/csrf";
import { enforceRateLimit } from "@/core/rate-limit";
import { normalizeLogin, verifyPassword } from "@/core/password";
import { attachSessionCookie, createSession } from "@/core/session";
import { getAvailableCenters } from "@/core/auth";
import { recordAudit } from "@/core/audit";
import { loginInputSchema } from "@/core/schemas";
import { User } from "@/modules/users/models";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    await connectDB();
    const env = getEnv();
    const ip = getClientIp(request);

    await enforceRateLimit({
      bucket: "login_ip",
      identifier: ip,
      limit: 30,
      windowSeconds: 60,
    });

    const input = await parseJsonBody(request, loginInputSchema);
    const login = normalizeLogin(input.login);

    await enforceRateLimit({
      bucket: "login_acct",
      identifier: login,
      limit: 15,
      windowSeconds: 60,
    });

    const user = await User.findOne({ login }).select("+passwordHash");
    if (!user) {
      await recordAudit({
        action: "auth.login",
        resourceType: "user",
        outcome: "denied",
        requestId,
        metadata: { reason: "unknown_user" },
      });
      throw unauthorized("Invalid login or password.");
    }

    if (user.status === "blocked") {
      await recordAudit({
        actorUserId: user._id,
        action: "auth.login",
        resourceType: "user",
        resourceId: user._id.toString(),
        outcome: "denied",
        requestId,
        metadata: { reason: "blocked" },
      });
      throw forbidden("This account has been blocked. Contact your administrator.");
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await recordAudit({
        actorUserId: user._id,
        action: "auth.login",
        resourceType: "user",
        resourceId: user._id.toString(),
        outcome: "denied",
        requestId,
        metadata: { reason: "locked" },
      });
      throw forbidden("Too many failed attempts. Please try again later.");
    }

    const ok = await verifyPassword(input.password, user.passwordHash);
    if (!ok) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const update: Record<string, unknown> = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= env.LOGIN_MAX_ATTEMPTS) {
        update.lockedUntil = new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60_000);
        update.failedLoginAttempts = 0;
      }
      await User.updateOne({ _id: user._id }, { $set: update });
      await recordAudit({
        actorUserId: user._id,
        action: "auth.login",
        resourceType: "user",
        resourceId: user._id.toString(),
        outcome: "denied",
        requestId,
        metadata: { reason: "bad_password" },
      });
      throw unauthorized("Invalid login or password.");
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      }
    );

    const centers = user.platformRole === "super_admin" ? [] : await getAvailableCenters(user._id);
    if (user.platformRole !== "super_admin" && centers.length === 0) throw forbidden("No active center is assigned to this account.");
    const defaultCenter = centers[0] ?? null;

    const { rawToken } = await createSession({
      userId: user._id.toString(),
      activeOrganizationId: defaultCenter?.organizationId ?? null,
      activeCenterId: defaultCenter?.centerId ?? null,
      userAgent: request.headers.get("user-agent"),
    });

    await recordAudit({
      actorUserId: user._id,
      actorRole: user.platformRole === "super_admin" ? "super_admin" : defaultCenter?.role ?? "user",
      action: "auth.login",
      resourceType: "session",
      outcome: "success",
      requestId,
    });

    const response = jsonOk(
      {
        user: {
          id: user._id.toString(),
          login: user.login,
          displayName: user.displayName,
          platformRole: user.platformRole,
          mustChangePassword: user.mustChangePassword,
        },
        redirectTo: user.mustChangePassword ? "/change-password" : "/dashboard",
      },
      200,
      requestId
    );
    attachSessionCookie(response, rawToken);
    return response;
  } catch (err) {
    return jsonError(err, requestId);
  }
}
