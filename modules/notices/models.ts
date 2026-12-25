import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface IAnnouncement {
  _id: Types.ObjectId;
  organizationId?: Types.ObjectId | null;
  centerId?: Types.ObjectId | null;
  classId?: Types.ObjectId | null;
  teacherOwnerId?: Types.ObjectId | null;
  scope: "platform" | "organization" | "center" | "class";
  audience: string[];
  title: string;
  body: string;
  authorId: Types.ObjectId;
  state: "draft" | "published" | "archived";
  publishedAt?: Date | null;
  expiresAt?: Date | null;
  readByUserIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", default: null },
    classId: { type: Schema.Types.ObjectId, ref: "Class", default: null },
    teacherOwnerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    scope: {
      type: String,
      enum: ["platform", "organization", "center", "class"],
      required: true,
    },
    audience: { type: [String], default: ["all"] },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    state: { type: String, enum: ["draft", "published", "archived"], default: "published" },
    publishedAt: { type: Date, default: () => new Date() },
    expiresAt: { type: Date, default: null },
    readByUserIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { collection: "announcements", timestamps: true }
);

announcementSchema.index({ organizationId: 1, centerId: 1, scope: 1, state: 1, publishedAt: -1 });
announcementSchema.index({ classId: 1, teacherOwnerId: 1, state: 1, publishedAt: -1 });

export const Announcement: Model<IAnnouncement> =
  mongoose.models.Announcement ||
  mongoose.model<IAnnouncement>("Announcement", announcementSchema);
