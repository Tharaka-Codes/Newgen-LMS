import { connection } from "next/server";
import { z } from "zod";
import { requireCenterScope } from "@/core/auth";
import { toObjectId } from "@/core/db";
import { forbidden, notFound } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { Enrollment } from "@/modules/learning/models";
import { Announcement, studentNoticeFilter } from "@/modules/notices/models";

const seenInput = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
});

async function studentScope(renew = true) {
  const ctx = await requireCenterScope(renew);
  if (ctx.activeRole !== "student" || !ctx.studentProfileId) throw forbidden();
  const scope = { organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId };
  const studentId = toObjectId(ctx.studentProfileId);
  const userId = ctx.userObjectId;
  const classIds = await Enrollment.distinct("classId", { ...scope, studentId, status: "active" as const });
  return {
    userId,
    announcements: studentNoticeFilter(scope.organizationId, scope.centerId, studentId, classIds),
  };
}

export async function GET() {
  await connection();
  try {
    const s = await studentScope(false);
    const announcements = await Announcement.distinct("_id", {
      ...s.announcements, readByUserIds: { $ne: s.userId },
    });
    return jsonOk({ announcements });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { id } = await parseJsonBody(request, seenInput);
    const { announcements, userId } = await studentScope();
    const result = await Announcement.updateOne(
      { ...announcements, _id: toObjectId(id) },
      { $addToSet: { readByUserIds: userId } },
      { timestamps: false }
    );
    if (!result.matchedCount) throw notFound();
    return jsonOk({ updated: true });
  } catch (error) {
    return jsonError(error);
  }
}
