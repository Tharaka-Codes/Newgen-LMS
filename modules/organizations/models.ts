import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface IOrganization {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  status: "active" | "suspended";
  mainCenterId?: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    mainCenterId: { type: Schema.Types.ObjectId, ref: "Center", default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "organizations", timestamps: true }
);

export const Organization: Model<IOrganization> =
  mongoose.models.Organization ||
  mongoose.model<IOrganization>("Organization", organizationSchema);

export interface ICenter {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  name: string;
  slug: string;
  isMain: boolean;
  timezone: string;
  address?: string;
  phone?: string;
  status: "active" | "archived";
  createdAt: Date;
  updatedAt: Date;
}

const centerSchema = new Schema<ICenter>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    isMain: { type: Boolean, default: false },
    timezone: { type: String, default: "Asia/Colombo" },
    address: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { collection: "centers", timestamps: true }
);

centerSchema.index({ organizationId: 1, slug: 1 }, { unique: true });
centerSchema.index({ organizationId: 1, status: 1, isMain: -1 });

export const Center: Model<ICenter> =
  mongoose.models.Center || mongoose.model<ICenter>("Center", centerSchema);

export interface ISetting {
  _id: Types.ObjectId;
  scope: "platform" | "organization" | "center";
  organizationId?: Types.ObjectId | null;
  centerId?: Types.ObjectId | null;
  key: string;
  value: unknown;
  revision: number;
  updatedBy?: Types.ObjectId | null;
  updatedAt: Date;
}

const settingSchema = new Schema<ISetting>(
  {
    scope: { type: String, enum: ["platform", "organization", "center"], required: true },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", default: null },
    key: { type: String, required: true, trim: true },
    value: { type: Schema.Types.Mixed, required: true },
    revision: { type: Number, default: 1 },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "settings", timestamps: true }
);

settingSchema.index({ scope: 1, organizationId: 1, centerId: 1, key: 1 }, { unique: true });

export const Setting: Model<ISetting> =
  mongoose.models.Setting || mongoose.model<ISetting>("Setting", settingSchema);
