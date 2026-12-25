import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface ISubject {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  name: string;
  code: string;
  normalizedCode: string;
  grades: number[];
  description?: string;
  status: "active" | "archived";
  createdBy: Types.ObjectId;
  ownerTeacherId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const subjectSchema = new Schema<ISubject>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, trim: true, maxlength: 24 },
    normalizedCode: { type: String, required: true, uppercase: true, trim: true },
    grades: { type: [Number], default: [] },
    description: { type: String, trim: true, default: "", maxlength: 400 },
    status: { type: String, enum: ["active", "archived"], default: "active" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    ownerTeacherId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "subjects", timestamps: true }
);

subjectSchema.index({ centerId: 1, normalizedCode: 1 }, { unique: true });
subjectSchema.index({ organizationId: 1, centerId: 1, status: 1, name: 1 });

export const Subject: Model<ISubject> =
  mongoose.models.Subject || mongoose.model<ISubject>("Subject", subjectSchema);

export interface IScheduleSlot {
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export interface IClass {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  subjectId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  title: string;
  slug: string;
  grade: number;
  term: string;
  schedule: IScheduleSlot[];
  specialDates: string[];
  room?: string;
  rankingsEnabled: boolean;
  status: "active" | "archived";
  createdBy: Types.ObjectId;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

const scheduleSlotSchema = new Schema<IScheduleSlot>(
  {
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
  },
  { _id: false }
);

const classSchema = new Schema<IClass>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    grade: { type: Number, required: true, min: 1, max: 13 },
    term: { type: String, trim: true, default: "2026 Term 1" },
    schedule: { type: [scheduleSlotSchema], default: [] },
    specialDates: { type: [String], default: [] },
    room: { type: String, trim: true, default: "" },
    rankingsEnabled: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "archived"], default: "active" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    revision: { type: Number, default: 1 },
  },
  { collection: "classes", timestamps: true }
);

classSchema.index({ centerId: 1, slug: 1 }, { unique: true });
classSchema.index({ organizationId: 1, centerId: 1, teacherOwnerId: 1, status: 1, _id: 1 });

export const ClassModel: Model<IClass> =
  mongoose.models.Class || mongoose.model<IClass>("Class", classSchema);

export interface IEnrollment {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  classId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  studentId: Types.ObjectId; // studentProfiles._id
  joinedAt: Date;
  endedAt?: Date | null;
  teacherNotes?: string;
  status: "active" | "ended";
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const enrollmentSchema = new Schema<IEnrollment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    studentId: { type: Schema.Types.ObjectId, ref: "StudentProfile", required: true },
    joinedAt: { type: Date, default: () => new Date() },
    endedAt: { type: Date, default: null },
    teacherNotes: { type: String, trim: true, default: "", maxlength: 600 },
    status: { type: String, enum: ["active", "ended"], default: "active" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "enrollments", timestamps: true }
);

enrollmentSchema.index(
  { classId: 1, studentId: 1 },
  { unique: true, partialFilterExpression: { status: "active" } }
);
enrollmentSchema.index({ organizationId: 1, centerId: 1, teacherOwnerId: 1, classId: 1, status: 1 });
enrollmentSchema.index({ organizationId: 1, studentId: 1, status: 1 });

export const Enrollment: Model<IEnrollment> =
  mongoose.models.Enrollment ||
  mongoose.model<IEnrollment>("Enrollment", enrollmentSchema);
