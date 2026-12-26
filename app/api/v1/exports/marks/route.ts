import { connection } from "next/server";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { forbidden, notFound } from "@/core/errors";
import { csvResponse, jsonError } from "@/core/http";
import { buildTeacherScopeFilter, requireCenterScope } from "@/core/auth";
import { toCsv } from "@/lib/format";
import { Assessment, Mark } from "@/modules/assessments/models";
import { computePercentage } from "@/modules/reporting/calculations";
import { StudentProfile, User } from "@/modules/users/models";

export async function GET(request: Request) {
  await connection();
  try {
    const ctx = await requireCenterScope();
    if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    const url = new URL(request.url);
    const assessmentId = url.searchParams.get("assessmentId") || "";
    if (!isValidObjectId(assessmentId)) throw notFound();

    await connectDB();
    const assessment = await Assessment.findOne({
      _id: toObjectId(assessmentId),
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
    }).lean();
    if (!assessment) throw notFound();

    const marks = await Mark.find({
      assessmentId: assessment._id,
      ...(ctx.activeRole === "teacher" ? { teacherOwnerId: ctx.userObjectId } : {}),
    }).lean();

    const profiles = await StudentProfile.find({
      _id: { $in: marks.map((m) => m.studentId) },
    }).lean();
    const users = await User.find({
      _id: { $in: profiles.map((p) => p.userId) },
    })
      .select("displayName")
      .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u.displayName]));
    const profileMap = new Map(profiles.map((p) => [p._id.toString(), p]));

    const rows = marks.map((m) => {
      const p = profileMap.get(m.studentId.toString());
      const name = p ? userMap.get(p.userId.toString()) ?? "Student" : "Student";
      const pct = computePercentage(m.score, m.maxMarksSnapshot);
      return [
        p?.admissionNumber ?? "",
        name,
        m.resultState,
        m.score ?? "",
        m.maxMarksSnapshot,
        pct !== null ? pct.toFixed(1) : "",
        m.gradeLabelSnapshot ?? "",
      ];
    });

    const csv = toCsv(
      ["Admission Number", "Student Name", "State", "Score", "Max Marks", "Percentage", "Grade"],
      rows
    );
    return csvResponse(`marks-${assessment.slug}.csv`, csv);
  } catch (err) {
    return jsonError(err);
  }
}
