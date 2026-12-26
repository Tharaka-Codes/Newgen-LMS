import { connection } from "next/server";
import { z } from "zod";
import { requireCenterScope } from "@/core/auth";
import { toObjectId } from "@/core/db";
import { forbidden } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { Enrollment } from "@/modules/learning/models";
import { Announcement, studentNoticeFilter } from "@/modules/notices/models";

const seenInput = z.object({
  section: z.literal("announcements"),
  ids: z.array(z.string().regex(/^[a-f0-9]{24}$/)).min(1).max(200),
});

async function studentScope() {
  const ctx = await requireCenterScope();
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
    const s = await studentScope();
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
    const { ids } = await parseJsonBody(request, seenInput);
    const { announcements, userId } = await studentScope();
    await Announcement.updateMany(
      { ...announcements, _id: { $in: ids.map(toObjectId) } },
      { $addToSet: { readByUserIds: userId } },
      { timestamps: false }
    );
    return jsonOk({ updated: true });
  } catch (error) {
    return jsonError(error);
  }
}
