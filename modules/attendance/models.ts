import mongoose, { Schema, type Model, type Types } from "mongoose";

export type AttendanceStatus = "present" | "late" | "absent" | "excused" | "unmarked";

export interface IAttendanceSession {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  targetType: "class" | "assessment_session";
  classId?: Types.ObjectId | null;
  assessmentSessionId?: Types.ObjectId | null;
  occurrenceKey: string;
  startsAt: Date;
  localDate: string; // YYYY-MM-DD
  state: "draft" | "finalized";
  revision: number;
  finalizedBy?: Types.ObjectId | null;
  finalizedAt?: Date | null;
  correctionReason?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSessionSchema = new Schema<IAttendanceSession>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetType: { type: String, enum: ["class", "assessment_session"], required: true },
    classId: { type: Schema.Types.ObjectId, ref: "Class", default: null },
    assessmentSessionId: { type: Schema.Types.ObjectId, ref: "AssessmentSession", default: null },
    occurrenceKey: { type: String, required: true, trim: true },
    startsAt: { type: Date, required: true },
    localDate: { type: String, required: true },
    state: { type: String, enum: ["draft", "finalized"], default: "draft" },
    revision: { type: Number, default: 1 },
    finalizedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    finalizedAt: { type: Date, default: null },
    correctionReason: { type: String, default: "", maxlength: 400 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "attendanceSessions", timestamps: true }
);

attendanceSessionSchema.index(
  { targetType: 1, classId: 1, assessmentSessionId: 1, occurrenceKey: 1 },
  { unique: true }
);
attendanceSessionSchema.index({
  organizationId: 1,
  centerId: 1,
  teacherOwnerId: 1,
  localDate: -1,
  _id: 1,
});

export const AttendanceSession: Model<IAttendanceSession> =
  mongoose.models.AttendanceSession ||
  mongoose.model<IAttendanceSession>("AttendanceSession", attendanceSessionSchema);

export interface IAttendanceEntry {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  sessionId: Types.ObjectId;
  studentId: Types.ObjectId; // studentProfiles._id
  status: AttendanceStatus;
  note?: string;
  markedBy?: Types.ObjectId | null;
  markedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceEntrySchema = new Schema<IAttendanceEntry>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "AttendanceSession", required: true },
    studentId: { type: Schema.Types.ObjectId, ref: "StudentProfile", required: true },
    status: {
      type: String,
      enum: ["present", "late", "absent", "excused", "unmarked"],
      default: "unmarked",
    },
    note: { type: String, default: "", maxlength: 200 },
    markedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    markedAt: { type: Date, default: null },
  },
  { collection: "attendanceEntries", timestamps: true }
);

attendanceEntrySchema.index({ sessionId: 1, studentId: 1 }, { unique: true });
attendanceEntrySchema.index({ organizationId: 1, centerId: 1, teacherOwnerId: 1, studentId: 1 });

export const AttendanceEntry: Model<IAttendanceEntry> =
  mongoose.models.AttendanceEntry ||
  mongoose.model<IAttendanceEntry>("AttendanceEntry", attendanceEntrySchema);
