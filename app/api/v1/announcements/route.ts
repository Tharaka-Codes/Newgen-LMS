import { listQuery } from "@/core/list-query";
import { connectDB, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound } from "@/core/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/core/http";
import { buildTeacherScopeFilter, requireAuth } from "@/core/auth";
import { announcementInputSchema } from "@/core/schemas";
import { recordAudit } from "@/core/audit";
import { ClassModel, Enrollment } from "@/modules/learning/models";
import { Announcement, noticeAudience, studentNoticeFilter } from "@/modules/notices/models";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const ctx = await requireAuth();
    await connectDB();

    let studentFilter;
    let orClauses: Array<Record<string, unknown>> = [{ scope: "platform", state: "published" }];

    if (ctx.organizationObjectId && ctx.centerObjectId) {
      orClauses.push(
        { scope: "organization", organizationId: ctx.organizationObjectId, state: "published" },
        {
          scope: "center",
          organizationId: ctx.organizationObjectId,
          centerId: ctx.centerObjectId,
          state: "published",
        }
      );

      if (ctx.activeRole === "teacher") {
        orClauses.push({
          scope: "class",
          ...buildTeacherScopeFilter(ctx),
          state: "published",
        });
      } else if (ctx.activeRole === "student" && ctx.studentProfileId) {
        const enrolled = await Enrollment.find({
          organizationId: ctx.organizationObjectId,
          centerId: ctx.centerObjectId,
          studentId: toObjectId(ctx.studentProfileId),
          status: "active",
        })
          .select("classId")
          .lean();
        studentFilter = studentNoticeFilter(ctx.organizationObjectId, ctx.centerObjectId,
          toObjectId(ctx.studentProfileId), enrolled.map(e => e.classId));
      } else if (["owner", "branch_admin"].includes(ctx.activeRole)) {
        orClauses.push({
          scope: "class",
          organizationId: ctx.organizationObjectId,
          centerId: ctx.centerObjectId,
          state: "published",
        });
      }
    } else if (ctx.platformRole === "super_admin") {
      orClauses = [{ scope: "platform" }];
    }

    const { match, skip, size } = listQuery(request, ["title","body"], "scope");
    const visibility = studentFilter ?? { $and: [{ $or: orClauses }, noticeAudience()] };
    const items = await Announcement.find({ $and: [visibility, match] })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip).limit(size + 1)
      .lean();

    return jsonOk(
      {
        more: items.length > size,
        announcements: items.slice(0, size).map((a) => {
          const canManage =
            (a.scope === "platform" && ctx.platformRole === "super_admin") ||
            (a.organizationId?.toString() === ctx.organizationId &&
              (ctx.activeRole === "owner" ||
                (ctx.activeRole === "branch_admin" && a.scope !== "organization" &&
                  a.centerId?.toString() === ctx.centerId) ||
                (ctx.activeRole === "teacher" &&
                  a.scope === "class" &&
                  a.centerId?.toString() === ctx.centerId &&
                  a.teacherOwnerId?.toString() === ctx.userId)));
          return {
            id: a._id.toString(),
            scope: a.scope,
            classId: a.classId?.toString() ?? null,
            resultAssessmentId: a.resultAssessmentId?.toString(),
            title: a.title,
            body: a.body,
            publishedAt: a.publishedAt,
            isRead: a.readByUserIds?.some((u) => u.toString() === ctx.userId) ?? false,
            canManage,
          };
        }),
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
    const ctx = await requireAuth();
    await connectDB();
    const input = await parseJsonBody(request, announcementInputSchema);

    let organizationId = ctx.organizationObjectId;
    let centerId = ctx.centerObjectId;
    let classId = null;
    let teacherOwnerId = null;

    if (input.scope === "platform") {
      if (ctx.platformRole !== "super_admin") throw forbidden();
      organizationId = null;
      centerId = null;
    } else if (input.scope === "organization" || input.scope === "center") {
      if (input.scope === "organization" && ctx.activeRole !== "owner") throw forbidden();
      if (!["owner", "branch_admin"].includes(ctx.activeRole)) {
        throw forbidden("Only center administrators can post center-wide notices.");
      }
    } else if (input.scope === "class") {
      if (ctx.activeRole !== "teacher") throw forbidden();
      if (!input.classId) throw notFound("Choose a class for this notice.");
      const cls = await ClassModel.findOne({
        _id: toObjectId(input.classId),
        organizationId: ctx.organizationObjectId,
        centerId: ctx.centerObjectId,
        status: "active",
        ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
      }).lean();
      if (!cls) throw notFound();
      classId = cls._id;
      teacherOwnerId = cls.teacherOwnerId;
    }

    const doc = await Announcement.create({
      organizationId,
      centerId,
      classId,
      teacherOwnerId,
      scope: input.scope,
      audience: input.audience,
      title: input.title,
      body: input.body,
      authorId: ctx.userObjectId,
      state: "published",
      publishedAt: new Date(),
    });

    await recordAudit({
      actorUserId: ctx.userObjectId,
      actorRole: ctx.activeRole,
      organizationId,
      centerId,
      action: "announcement.create",
      resourceType: "announcement",
      resourceId: doc._id.toString(),
      outcome: "success",
      requestId,
    });

    return jsonOk({ id: doc._id.toString() }, 201, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
