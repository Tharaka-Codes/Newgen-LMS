import { connection } from "next/server";
import { createRequestId } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { requireAuth } from "@/core/auth";

export async function GET() {
  await connection();
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    return jsonOk(
      {
        userId: ctx.userId,
        login: ctx.login,
        displayName: ctx.displayName,
        email: ctx.email ?? "",
        phone: ctx.phone ?? "",
        platformRole: ctx.platformRole,
        activeRole: ctx.activeRole,
        mustChangePassword: ctx.mustChangePassword,
        organizationId: ctx.organizationId,
        organizationName: ctx.organizationName,
        centerId: ctx.centerId,
        centerName: ctx.centerName,
        centerTimezone: ctx.centerTimezone,
        studentProfileId: ctx.studentProfileId,
        preferences: ctx.preferences,
        availableCenters: ctx.availableCenters,
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
