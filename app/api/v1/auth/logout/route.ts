import { createRequestId } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { assertTrustedOrigin } from "@/core/csrf";
import { getOptionalAuthContext } from "@/core/auth";
import { clearSessionCookie, revokeSessionById } from "@/core/session";
import { recordAudit } from "@/core/audit";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    assertTrustedOrigin(request);
    const ctx = await getOptionalAuthContext();
    if (ctx) {
      await revokeSessionById(ctx.sessionId, ctx.userId);
      await recordAudit({
        actorUserId: ctx.userObjectId,
        actorRole: ctx.activeRole,
        action: "auth.logout",
        resourceType: "session",
        resourceId: ctx.sessionId,
        outcome: "success",
        requestId,
      });
    }
    const response = jsonOk({ signedOut: true }, 200, requestId);
    clearSessionCookie(response);
    return response;
  } catch (err) {
    return jsonError(err, requestId);
  }
}
