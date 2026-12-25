import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface IRelease {
  _id: Types.ObjectId;
  version: string;
  buildRef: string;
  notes: string;
  state: "draft" | "published";
  publishedBy?: Types.ObjectId | null;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const releaseSchema = new Schema<IRelease>(
  {
    version: { type: String, required: true, unique: true, trim: true },
    buildRef: { type: String, default: "local", trim: true },
    notes: { type: String, default: "", maxlength: 4000 },
    state: { type: String, enum: ["draft", "published"], default: "draft" },
    publishedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    publishedAt: { type: Date, default: null },
  },
  { collection: "releases", timestamps: true }
);

export const Release: Model<IRelease> =
  mongoose.models.Release || mongoose.model<IRelease>("Release", releaseSchema);

export interface IMigration {
  _id: Types.ObjectId;
  migrationId: string;
  checksum: string;
  appliedAt: Date;
}

const migrationSchema = new Schema<IMigration>(
  {
    migrationId: { type: String, required: true, unique: true },
    checksum: { type: String, required: true },
    appliedAt: { type: Date, default: () => new Date() },
  },
  { collection: "migrations", timestamps: false }
);

export const Migration: Model<IMigration> =
  mongoose.models.Migration ||
  mongoose.model<IMigration>("Migration", migrationSchema);
