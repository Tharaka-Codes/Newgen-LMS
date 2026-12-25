import { createRequestId, notFound } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { isValidObjectId } from "@/core/db";
import { assertTrustedOrigin } from "@/core/csrf";
import { requireAuth } from "@/core/auth";
import { revokeSessionById } from "@/core/session";
import { recordAudit } from "@/core/audit";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    assertTrustedOrigin(request);
    const ctx = await requireAuth();
    const { id } = await context.params;
    if (!isValidObjectId(id)) throw notFound();

    const ok = await revokeSessionById(id, ctx.userId);
    if (!ok) throw notFound();

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      action: "auth.revoke_session",
      resourceType: "session",
      resourceId: id,
      outcome: "success",
      requestId,
    });

    return jsonOk({ revoked: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
