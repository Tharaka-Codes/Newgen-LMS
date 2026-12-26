import { connection } from "next/server";
import { connectDB, isValidObjectId, toObjectId } from "@/core/db";
import { createRequestId, forbidden, notFound } from "@/core/errors";
import { jsonError, jsonOk } from "@/core/http";
import { buildTeacherScopeFilter, requireCenterScope } from "@/core/auth";
import { Assessment, Mark } from "@/modules/assessments/models";
import { AttendanceEntry, AttendanceSession } from "@/modules/attendance/models";
import { ClassModel, Enrollment, Subject } from "@/modules/learning/models";
import {
  computeAttendanceRate,
  computePercentage,
  computeWeightedOverall,
} from "@/modules/reporting/calculations";
import { CenterAssignment, StudentProfile, User } from "@/modules/users/models";

/**
 * Single-student analysis endpoint with strict per-teacher isolation.
 * - Students can ONLY read their own published marks (studentId ignored and resolved on server).
 * - Teachers can ONLY see marks/attendance where teacherOwnerId === actor.userId!
 */
export async function GET(request: Request) {
  await connection();
  const requestId = createRequestId();
  try {
    const ctx = await requireCenterScope();
    await connectDB();

    const url = new URL(request.url);
    let targetStudentId = url.searchParams.get("studentId") || "";

    if (ctx.activeRole === "student") {
      if (!ctx.studentProfileId) {
        return jsonOk({ student: null, overall: null, results: [], attendance: null }, 200, requestId);
      }
      targetStudentId = ctx.studentProfileId;
    } else if (!["teacher", "owner", "branch_admin"].includes(ctx.activeRole)) {
      throw forbidden();
    }

    if (!isValidObjectId(targetStudentId)) {
      throw notFound("Select a student to view their report.");
    }

    const profile = await StudentProfile.findOne({
      userId: { $in: await CenterAssignment.distinct("userId", {
        organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId, role: "student", status: "active",
      }) },
      _id: toObjectId(targetStudentId),
      organizationId: ctx.organizationObjectId,
    }).lean();
    if (!profile) throw notFound();

    if (ctx.activeRole === "teacher" && String(profile.createdBy) !== ctx.userId &&
        !await Enrollment.exists({ ...buildTeacherScopeFilter(ctx), studentId: profile._id, status: "active" })) throw notFound();
    const studentUser = await User.findById(profile.userId).select("displayName login").lean();

    const markFilter: Record<string, unknown> = {
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      studentId: profile._id,
      publishedAt: { $ne: null },
    };

    const attendanceFilter: Record<string, unknown> = {
      organizationId: ctx.organizationObjectId,
      centerId: ctx.centerObjectId,
      studentId: profile._id,
    };

    if (ctx.activeRole === "teacher") {
      // NON-NEGOTIABLE §2A.5: Teacher A NEVER sees Teacher B's marks, counts, or combined average!
      const scope = buildTeacherScopeFilter(ctx);
      Object.assign(markFilter, scope);
      Object.assign(attendanceFilter, scope);
    }

    const [marks, entries] = await Promise.all([
      Mark.find(markFilter).sort({ publishedAt: -1, _id: -1 }).lean(),
      AttendanceEntry.find(attendanceFilter).lean(),
    ]);

    const assessmentIds = Array.from(new Set(marks.map((m) => m.assessmentId.toString()))).map(toObjectId);
    const classIds = Array.from(new Set(marks.map((m) => m.classId.toString()))).map(toObjectId);
    const finalizedSessionIds =
      entries.length > 0
        ? (
            await AttendanceSession.find({
              _id: { $in: entries.map((e) => e.sessionId) },
              state: "finalized",
            })
              .select("_id")
              .lean()
          ).map((s) => s._id.toString())
        : [];
    const finalizedSet = new Set(finalizedSessionIds);

    const [assessments, classes] = await Promise.all([
      Assessment.find({ _id: { $in: assessmentIds } }).select("title type localDate").lean(),
      ClassModel.find({
        _id: { $in: classIds }, organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId,
        ...(ctx.activeRole === "teacher" ? buildTeacherScopeFilter(ctx) : {}),
      }).select("title subjectId").lean(),
    ]);
    const subjects = await Subject.find({
      _id: { $in: classes.map(c => c.subjectId) },
      organizationId: ctx.organizationObjectId, centerId: ctx.centerObjectId,
    }).select("name").lean();
    const names = new Map(subjects.map(subject => [String(subject._id), subject.name]));
    const assessmentMap = new Map(assessments.map((a) => [a._id.toString(), a]));
    const classMap = new Map(classes.map((c) => [c._id.toString(), c]));

    const overall = computeWeightedOverall(
      marks.map((m) => ({
        score: m.score,
        maxMarks: m.maxMarksSnapshot,
        resultState: m.resultState,
      }))
    );

    const attCounts = { present: 0, late: 0, absent: 0, excused: 0 };
    for (const e of entries) {
      if (!finalizedSet.has(e.sessionId.toString())) continue;
      if (e.status === "present") attCounts.present += 1;
      else if (e.status === "late") attCounts.late += 1;
      else if (e.status === "absent") attCounts.absent += 1;
      else if (e.status === "excused") attCounts.excused += 1;
    }

    return jsonOk(
      {
        showInsights: ctx.activeRole === "teacher",
        student: {
          id: profile._id.toString(),
          displayName: studentUser?.displayName ?? "Student",
          admissionNumber: profile.admissionNumber,
          grade: profile.grade,
        },
        overall,
        attendance: {
          ...attCounts,
          rate: computeAttendanceRate(attCounts),
        },
        results: marks.map((m) => {
          const a = assessmentMap.get(m.assessmentId.toString());
          const c = classMap.get(m.classId.toString());
          return {
            id: m._id.toString(),
            assessmentId: m.assessmentId.toString(),
            title: a?.title ?? "Assessment",
            type: a?.type ?? "test",
            subjectId: String(c?.subjectId ?? m.classId),
            subjectName: names.get(String(c?.subjectId)) ?? c?.title ?? "Unknown subject",
            classTitle: c?.title ?? "Class",
            localDate: a?.localDate ?? "",
            score: m.score,
            maxMarks: m.maxMarksSnapshot,
            percentage: computePercentage(m.score, m.maxMarksSnapshot),
            grade: m.gradeLabelSnapshot ?? "",
            resultState: m.resultState,
            publishedAt: m.publishedAt,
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
