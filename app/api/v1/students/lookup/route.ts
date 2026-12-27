import { connection } from "next/server";
import { enforceRateLimit } from "@/core/rate-limit";
import { ClassModel } from "@/modules/learning/models";
import { buildTeacherScopeFilter } from "@/core/auth";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { requireCenterScope } from "@/core/auth";
import { normalizeAdmissionNumber } from "@/lib/format";
import { CenterAssignment, StudentProfile, User } from "@/modules/users/models";

/**
 * Exact admission number lookup for enrolling a known student without exposing
 * a center-wide student directory to teachers.
 */
export async function GET(request: Request) {
  await connection();
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    const url = new URL(request.url);
    const raw = (url.searchParams.get("admissionNumber") || "").trim();
    if (!raw) throw notFound("Enter an exact admission number.");

    await connectDB();
    let grade: number | undefined;
    if (ctx.activeRole === "teacher") {
      await enforceRateLimit({ bucket: "admission-lookup", identifier: ctx.userId, limit: 30, windowSeconds: 60 });
      const classId = url.searchParams.get("classId") ?? "";
      if (!isValidObjectId(classId)) throw notFound();
      const cls = await ClassModel.findOne({ ...buildTeacherScopeFilter(ctx), _id: toObjectId(classId), status: "active" }).lean();
      if (!cls) throw notFound();
      grade = cls.grade;
    }
    const profile = await StudentProfile.findOne({
      userId: { $in: await CenterAssignment.distinct("userId", {
        organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId, role: "student", status: "active",
      }) },
      organizationId: ctx.organizationObjectId,
      ...(grade ? { grade } : {}),
      normalizedAdmissionNumber: normalizeAdmissionNumber(raw),
      status: "active",
    })
      .select("_id userId admissionNumber grade")
      .lean();

    if (!profile) throw notFound("No student found with that admission number.");
    const user = await User.findById(profile.userId).select("displayName").lean();

    return jsonOk(
      {
        student: {
          id: profile._id.toString(),
          displayName: user?.displayName ?? "Student",
          admissionNumber: profile.admissionNumber,
          grade: profile.grade,
        },
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
