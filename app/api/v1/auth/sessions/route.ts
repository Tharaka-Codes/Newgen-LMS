import { connectDB } from "@/core/db";
import { createRequestId } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { assertTrustedOrigin } from "@/core/csrf";
import { requireAuth } from "@/core/auth";
import { revokeOtherSessions } from "@/core/session";
import { recordAudit } from "@/core/audit";
import { Session } from "@/modules/users/models";

export async function GET() {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    await connectDB();
    const now = new Date();
    const sessions = await Session.find({
      userId: ctx.userObjectId,
      revokedAt: null,
      expiresAt: { $gt: now },
      idleExpiresAt: { $gt: now },
    })
      .sort({ createdAt: -1, _id: -1 })
      .select("_id deviceLabel lastSeenAt createdAt")
      .lean();

    return jsonOk(
      {
        sessions: sessions.map((s) => ({
          id: s._id.toString(),
          deviceLabel: s.deviceLabel,
          lastSeenAt: s.lastSeenAt,
          createdAt: s.createdAt,
          isCurrent: s._id.toString() === ctx.sessionId,
        })),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function DELETE(request: Request) {
  const requestId = createRequestId();
  try {
    assertTrustedOrigin(request);
    const ctx = await requireAuth();
    const count = await revokeOtherSessions(ctx.sessionId, ctx.userId);
    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      action: "auth.revoke_other_sessions",
      resourceType: "session",
      outcome: "success",
      requestId,
      metadata: { count },
    });
    return jsonOk({ revokedCount: count }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
