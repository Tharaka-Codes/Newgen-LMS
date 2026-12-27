import type { Types } from "mongoose";
import { AttendanceEntry, AttendanceSession, type AttendanceStatus } from "@/modules/attendance/models";

type Sitting = {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  classId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  localDate: string;
};

// A finished register is the historical roster, even if the class changes later.
export async function testRegister(sitting: Sitting) {
  const { organizationId, centerId, teacherOwnerId, classId, localDate } = sitting;
  const scope = { organizationId, centerId, teacherOwnerId };
  const session = await AttendanceSession.findOne({
    ...scope, classId, localDate, targetType: "assessment_session",
    assessmentSessionId: sitting._id, state: "finalized",
  }).select("_id").lean();
  if (!session) return null;
  const entries = await AttendanceEntry.find({ ...scope, sessionId: session._id }).select("studentId status").lean();
  if (!entries.length || entries.some(e => e.status === "unmarked")) return null;
  return new Map(entries.map(e => [String(e.studentId), e.status]));
}

export function canScore(status?: AttendanceStatus) {
  return status === "present" || status === "late";
}
