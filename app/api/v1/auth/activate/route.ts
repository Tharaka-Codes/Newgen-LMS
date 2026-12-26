import { connectDB } from "@/core/db";
import { createRequestId, badRequest } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { getClientIp } from "@/core/csrf";
import { enforceRateLimit } from "@/core/rate-limit";
import { digestToken, hashPassword, normalizeLogin } from "@/core/password";
import { activateInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { attachSessionCookie, createSession } from "@/core/session";
import { getAvailableCenters } from "@/core/auth";
import { SetupToken, User } from "@/modules/users/models";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    await connectDB();
    await enforceRateLimit({
      bucket: "activate_ip",
      identifier: getClientIp(request),
      limit: 15,
      windowSeconds: 60,
    });

    const input = await parseJsonBody(request, activateInputSchema);
    const login = normalizeLogin(input.login);
    const user = await User.findOne({ login }).lean();
    if (!user || user.status === "blocked") {
      throw badRequest("Invalid or expired setup code.");
    }

    const digest = digestToken(input.setupCode.trim().toUpperCase());
    const now = new Date();
    const consumed = await SetupToken.findOneAndUpdate(
      {
        userId: user._id,
        digest,
        usedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } },
      { returnDocument: "after" }
    );

    if (!consumed) {
      throw badRequest("Invalid or expired setup code.");
    }

    const passwordHash = await hashPassword(input.password);
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordHash,
          status: "active",
          mustChangePassword: false,
          passwordChangedAt: now,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        $inc: { authVersion: 1 },
      }
    );

    const centers = user.platformRole === "super_admin" ? [] : await getAvailableCenters(user._id);
    const defaultCenter = centers[0] ?? null;

    const { rawToken } = await createSession({
      userId: user._id.toString(),
      activeOrganizationId: defaultCenter?.organizationId ?? null,
      activeCenterId: defaultCenter?.centerId ?? null,
      userAgent: request.headers.get("user-agent"),
    });

    await recordAudit({
      actorUserId: user._id,
      action: "auth.activate",
      resourceType: "user",
      resourceId: user._id.toString(),
      outcome: "success",
      requestId,
    });

    const response = jsonOk({ activated: true, redirectTo: "/dashboard" }, 200, requestId);
    attachSessionCookie(response, rawToken);
    return response;
  } catch (err) {
    return jsonError(err, requestId);
  }
}
