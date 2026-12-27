import mongoose, { Schema, type Model, type InferSchemaType } from "mongoose";

const studySessionSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true },
  centerId: { type: Schema.Types.ObjectId, required: true },
  studentId: { type: Schema.Types.ObjectId, required: true },
  course: { type: String, required: true, maxlength: 100 },
  day: { type: String, required: true },
  minutes: { type: Number, required: true, min: 1, max: 1440 },
  note: { type: String, maxlength: 240 },
}, { timestamps: true });

studySessionSchema.index({ organizationId: 1, centerId: 1, studentId: 1, day: -1, _id: -1 });
type Study = InferSchemaType<typeof studySessionSchema>;
export const StudySession = (mongoose.models.StudySession as Model<Study>) ||
  mongoose.model("StudySession", studySessionSchema);

const studyGoalSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true },
  centerId: { type: Schema.Types.ObjectId, required: true },
  studentId: { type: Schema.Types.ObjectId, required: true },
  minutes: { type: Number, required: true, min: 1, max: 1440 },
}, { timestamps: true });
studyGoalSchema.index({ organizationId: 1, centerId: 1, studentId: 1 }, { unique: true });
type Goal = InferSchemaType<typeof studyGoalSchema>;
export const StudyGoal = (mongoose.models.StudyGoal as Model<Goal>) ||
  mongoose.model("StudyGoal", studyGoalSchema);
