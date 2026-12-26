import { listQuery } from "@/core/list-query";
import { connectDB } from "@/core/db";
import { createRequestId } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { requireSuperAdmin } from "@/core/auth";
import { releaseInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { APP_BUILD_REF, APP_VERSION } from "@/core/version";
import { Release } from "@/modules/releases/models";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await connectDB();
    await requireSuperAdmin();
    const { match, skip, size } = listQuery(request, ["version","buildRef","notes"], "state");
    const releases = await Release.find(match).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(size + 1).lean();
    return jsonOk(
      {
        currentVersion: APP_VERSION,
        buildRef: APP_BUILD_REF,
        more: releases.length > size,
        releases: releases.slice(0, size).map((r) => ({
          id: r._id.toString(),
          version: r.version,
          buildRef: r.buildRef,
          notes: r.notes,
          state: r.state,
          publishedAt: r.publishedAt ?? null,
        })),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireSuperAdmin();
    await connectDB();
    const input = await parseJsonBody(request, releaseInputSchema);

    const release = await Release.create({
      version: input.version,
      buildRef: input.buildRef,
      notes: input.notes,
      state: input.state,
      publishedBy: input.state === "published" ? ctx.userObjectId : null,
      publishedAt: input.state === "published" ? new Date() : null,
    });

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      action: "release.create",
      resourceType: "release",
      resourceId: release._id.toString(),
      outcome: "success",
      requestId,
      metadata: { version: release.version, state: release.state },
    });

    return jsonOk({ id: release._id.toString(), version: release.version }, 201, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
