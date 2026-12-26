import { connection } from "next/server";
import { listQuery } from "@/core/list-query";
import { connectDB } from "@/core/db";
import { createRequestId, forbidden } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { requireAuth } from "@/core/auth";
import { AuditEvent } from "@/core/audit";

export async function GET(request: Request) {
  await connection();
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    if (!["super_admin", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    await connectDB();
    const filter: Record<string, unknown> = {};
    if (ctx.activeRole === "owner") {
      filter.organizationId = ctx.organizationObjectId;
    } else if (ctx.activeRole === "branch_admin") {
      filter.organizationId = ctx.organizationObjectId;
      filter.centerId = ctx.centerObjectId;
    }

    const { match, skip, size } = listQuery(request, ["actorRole","action","resourceType","requestId","outcome"], "actorRole");
    const events = await AuditEvent.find({ $and: [filter, match] })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip).limit(size + 1)
      .lean();

    return jsonOk(
      {
        more: events.length > size,
        events: events.slice(0, size).map((e) => ({
          id: e._id.toString(),
          actorRole: e.actorRole ?? "—",
          action: e.action,
          resourceType: e.resourceType,
          resourceId: e.resourceId ?? "",
          outcome: e.outcome,
          requestId: e.requestId ?? "",
          createdAt: e.createdAt,
        })),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
