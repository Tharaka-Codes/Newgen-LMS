import mongoose, { Schema, type Model, type Types } from "mongoose";

export type AssessmentType = "quiz" | "test" | "exam" | "paper" | "assignment";
export type AssessmentState = "scheduled" | "draft" | "ready" | "published" | "archived";
export type MarkResultState = "unmarked" | "scored" | "absent" | "excused";

export interface IGradeBand {
  label: string;
  minPercent: number;
  maxPercent: number;
}

export const DEFAULT_GRADE_BANDS: IGradeBand[] = [
  { label: "A", minPercent: 75, maxPercent: 100 },
  { label: "B", minPercent: 65, maxPercent: 74.999 },
  { label: "C", minPercent: 55, maxPercent: 64.999 },
  { label: "S", minPercent: 35, maxPercent: 54.999 },
  { label: "W", minPercent: 0, maxPercent: 34.999 },
];

export interface IAssessment {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  classId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  title: string;
  type: AssessmentType;
  slug: string;
  scheduledAt: Date;
  localDate: string;
  maxMarks: number;
  state: AssessmentState;
  gradingScale: IGradeBand[];
  gradingPolicyVersion: number;
  publishedAt?: Date | null;
  createdBy: Types.ObjectId;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

const gradeBandSchema = new Schema<IGradeBand>(
  {
    label: { type: String, required: true, trim: true },
    minPercent: { type: Number, required: true, min: 0, max: 100 },
    maxPercent: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false }
);

const assessmentSchema = new Schema<IAssessment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    type: {
      type: String,
      enum: ["quiz", "test", "exam", "paper", "assignment"],
      default: "test",
    },
    slug: { type: String, required: true, lowercase: true, trim: true },
    scheduledAt: { type: Date, required: true },
    localDate: { type: String, required: true },
    maxMarks: { type: Number, required: true, min: 1, max: 1000 },
    state: {
      type: String,
      enum: ["scheduled", "draft", "ready", "published", "archived"],
      default: "scheduled",
    },
    gradingScale: { type: [gradeBandSchema], default: () => DEFAULT_GRADE_BANDS },
    gradingPolicyVersion: { type: Number, default: 1 },
    publishedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    revision: { type: Number, default: 1 },
  },
  { collection: "assessments", timestamps: true }
);

assessmentSchema.index({ centerId: 1, slug: 1 }, { unique: true });
assessmentSchema.index({
  organizationId: 1,
  centerId: 1,
  teacherOwnerId: 1,
  scheduledAt: -1,
  _id: 1,
});
assessmentSchema.index({ classId: 1, state: 1 });

export const Assessment: Model<IAssessment> =
  mongoose.models.Assessment ||
  mongoose.model<IAssessment>("Assessment", assessmentSchema);

export interface IAssessmentSession {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  classId: Types.ObjectId;
  assessmentId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  attempt: number;
  label: string;
  startsAt: Date;
  localDate: string;
  maxMarks: number;
  state: "scheduled" | "draft" | "ready" | "published";
  publishedAt?: Date | null;
  rosterStudentIds: Types.ObjectId[];
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

const assessmentSessionSchema = new Schema<IAssessmentSession>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    assessmentId: { type: Schema.Types.ObjectId, ref: "Assessment", required: true },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    attempt: { type: Number, default: 1, min: 1 },
    label: { type: String, default: "Main sitting" },
    startsAt: { type: Date, required: true },
    localDate: { type: String, required: true },
    maxMarks: { type: Number, required: true, min: 1, max: 1000 },
    state: {
      type: String,
      enum: ["scheduled", "draft", "ready", "published"],
      default: "scheduled",
    },
    publishedAt: { type: Date, default: null },
    rosterStudentIds: { type: [Schema.Types.ObjectId], default: [] },
    revision: { type: Number, default: 1 },
  },
  { collection: "assessmentSessions", timestamps: true }
);

assessmentSessionSchema.index({ assessmentId: 1, attempt: 1 }, { unique: true });
assessmentSessionSchema.index({ organizationId: 1, centerId: 1, teacherOwnerId: 1, localDate: -1 });

export const AssessmentSession: Model<IAssessmentSession> =
  mongoose.models.AssessmentSession ||
  mongoose.model<IAssessmentSession>("AssessmentSession", assessmentSessionSchema);

export interface IMark {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  teacherOwnerId: Types.ObjectId;
  classId: Types.ObjectId;
  assessmentId: Types.ObjectId;
  assessmentSessionId: Types.ObjectId;
  studentId: Types.ObjectId; // studentProfiles._id
  score: number | null;
  resultState: MarkResultState;
  maxMarksSnapshot: number;
  gradeLabelSnapshot?: string;
  remarks?: string;
  enteredBy?: Types.ObjectId | null;
  revision: number;
  publishedAt?: Date | null;
  correctionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const markSchema = new Schema<IMark>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    assessmentId: { type: Schema.Types.ObjectId, ref: "Assessment", required: true },
    assessmentSessionId: { type: Schema.Types.ObjectId, ref: "AssessmentSession", required: true },
    studentId: { type: Schema.Types.ObjectId, ref: "StudentProfile", required: true },
    score: { type: Number, default: null },
    resultState: {
      type: String,
      enum: ["unmarked", "scored", "absent", "excused"],
      default: "unmarked",
    },
    maxMarksSnapshot: { type: Number, required: true, min: 1 },
    gradeLabelSnapshot: { type: String, default: "" },
    remarks: { type: String, default: "", maxlength: 300 },
    enteredBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    revision: { type: Number, default: 1 },
    publishedAt: { type: Date, default: null },
    correctionReason: { type: String, default: "", maxlength: 400 },
  },
  { collection: "marks", timestamps: true }
);

markSchema.index({ assessmentSessionId: 1, studentId: 1 }, { unique: true });
markSchema.index({
  organizationId: 1,
  centerId: 1,
  teacherOwnerId: 1,
  studentId: 1,
  publishedAt: -1,
});
markSchema.index({ organizationId: 1, studentId: 1, publishedAt: -1 });

export const Mark: Model<IMark> =
  mongoose.models.Mark || mongoose.model<IMark>("Mark", markSchema);
