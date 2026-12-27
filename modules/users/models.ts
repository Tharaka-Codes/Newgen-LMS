import mongoose, { Schema, type Model, type Types } from "mongoose";

export type PlatformRole = "none" | "super_admin";
export type UserStatus = "invited" | "active" | "blocked";
export type OrganizationRole = "owner" | "branch_admin" | "teacher" | "staff" | "student";
export type CenterRole = "owner" | "branch_admin" | "teacher" | "staff" | "student";

export interface IUser {
  _id: Types.ObjectId;
  login: string;
  displayName: string;
  email?: string;
  phone?: string;
  passwordHash: string;
  platformRole: PlatformRole;
  status: UserStatus;
  mustChangePassword: boolean;
  authVersion: number;
  passwordChangedAt?: Date | null;
  failedLoginAttempts: number;
  lockedUntil?: Date | null;
  lastLoginAt?: Date | null;
  preferences: {
    largeText: boolean;
    compactMode: boolean;
    seasonalAnimation: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    login: { type: String, required: true, unique: true, lowercase: true, trim: true },
    displayName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, default: undefined },
    phone: { type: String, trim: true, default: undefined },
    passwordHash: { type: String, required: true, select: false },
    platformRole: { type: String, enum: ["none", "super_admin"], default: "none" },
    status: { type: String, enum: ["invited", "active", "blocked"], default: "invited" },
    mustChangePassword: { type: Boolean, default: false },
    authVersion: { type: Number, default: 1 },
    passwordChangedAt: { type: Date, default: null },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    preferences: {
      largeText: { type: Boolean, default: false },
      compactMode: { type: Boolean, default: false },
      seasonalAnimation: { type: Boolean, default: false },
    },
  },
  { collection: "users", timestamps: true }
);

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", userSchema);

export interface IMembership {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  userId: Types.ObjectId;
  organizationRole: OrganizationRole;
  status: "invited" | "active" | "suspended" | "left";
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<IMembership>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    organizationRole: {
      type: String,
      enum: ["owner", "branch_admin", "teacher", "staff", "student"],
      required: true,
    },
    status: {
      type: String,
      enum: ["invited", "active", "suspended", "left"],
      default: "active",
    },
  },
  { collection: "memberships", timestamps: true }
);

membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, status: 1 });

export const Membership: Model<IMembership> =
  mongoose.models.Membership ||
  mongoose.model<IMembership>("Membership", membershipSchema);

export interface ICenterAssignment {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  membershipId: Types.ObjectId;
  userId: Types.ObjectId;
  role: CenterRole;
  subjectIds?: Types.ObjectId[];
  status: "active" | "revoked";
  permissionOverrides: {
    allow: string[];
    deny: string[];
  };
  createdAt: Date;
  updatedAt: Date;
}

const centerAssignmentSchema = new Schema<ICenterAssignment>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    membershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: {
      type: String,
      enum: ["owner", "branch_admin", "teacher", "staff", "student"],
      required: true,
    },
    status: { type: String, enum: ["active", "revoked"], default: "active" },
    subjectIds: { type: [Schema.Types.ObjectId], default: undefined },
    permissionOverrides: {
      allow: { type: [String], default: [] },
      deny: { type: [String], default: [] },
    },
  },
  { collection: "centerAssignments", timestamps: true }
);

centerAssignmentSchema.index({ centerId: 1, membershipId: 1, role: 1 }, { unique: true });
centerAssignmentSchema.index({ userId: 1, status: 1, organizationId: 1, centerId: 1 });

export const CenterAssignment: Model<ICenterAssignment> =
  mongoose.models.CenterAssignment ||
  mongoose.model<ICenterAssignment>("CenterAssignment", centerAssignmentSchema);

export interface IStudentProfile {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  membershipId: Types.ObjectId;
  userId: Types.ObjectId;
  admissionNumber: string;
  normalizedAdmissionNumber: string;
  grade: number;
  guardianName?: string;
  guardianPhone?: string;
  dateOfBirth?: string;
  status: "active" | "archived";
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const studentProfileSchema = new Schema<IStudentProfile>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    membershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    admissionNumber: { type: String, required: true, trim: true },
    normalizedAdmissionNumber: { type: String, required: true, uppercase: true, trim: true },
    grade: { type: Number, required: true, min: 1, max: 13 },
    guardianName: { type: String, trim: true, default: "" },
    guardianPhone: { type: String, trim: true, default: "" },
    dateOfBirth: { type: String, default: "" },
    status: { type: String, enum: ["active", "archived"], default: "active" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "studentProfiles", timestamps: true }
);

studentProfileSchema.index({ organizationId: 1, membershipId: 1 }, { unique: true });
studentProfileSchema.index(
  { organizationId: 1, normalizedAdmissionNumber: 1 },
  { unique: true, partialFilterExpression: { status: "active" } }
);
studentProfileSchema.index({ organizationId: 1, userId: 1 });

export const StudentProfile: Model<IStudentProfile> =
  mongoose.models.StudentProfile ||
  mongoose.model<IStudentProfile>("StudentProfile", studentProfileSchema);

export interface IStaffGrant {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  centerId: Types.ObjectId;
  membershipId: Types.ObjectId;
  userId: Types.ObjectId;
  targetType: "center" | "class" | "assessment";
  targetId: Types.ObjectId;
  actions: string[];
  expiresAt?: Date | null;
  revokedAt?: Date | null;
  grantedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const staffGrantSchema = new Schema<IStaffGrant>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", required: true },
    membershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetType: { type: String, enum: ["center", "class", "assessment"], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    actions: { type: [String], default: [] },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    grantedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "staffGrants", timestamps: true }
);

staffGrantSchema.index({ userId: 1, organizationId: 1, centerId: 1, revokedAt: 1 });
staffGrantSchema.index({ targetType: 1, targetId: 1 });

export const StaffGrant: Model<IStaffGrant> =
  mongoose.models.StaffGrant ||
  mongoose.model<IStaffGrant>("StaffGrant", staffGrantSchema);

export interface ISession {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenDigest: string;
  activeOrganizationId?: Types.ObjectId | null;
  activeCenterId?: Types.ObjectId | null;
  deviceLabel: string;
  lastSeenAt: Date;
  idleExpiresAt: Date;
  expiresAt: Date;
  revokedAt?: Date | null;
  lastAuthAt: Date;
  createdAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tokenDigest: { type: String, required: true, unique: true },
    activeOrganizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    activeCenterId: { type: Schema.Types.ObjectId, ref: "Center", default: null },
    deviceLabel: { type: String, default: "Browser", maxlength: 120 },
    lastSeenAt: { type: Date, default: () => new Date() },
    idleExpiresAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    revokedAt: { type: Date, default: null },
    lastAuthAt: { type: Date, default: () => new Date() },
  },
  { collection: "sessions", timestamps: { createdAt: true, updatedAt: false } }
);

sessionSchema.index({ userId: 1, revokedAt: 1 });

export const Session: Model<ISession> =
  mongoose.models.Session || mongoose.model<ISession>("Session", sessionSchema);

export interface ISetupToken {
  _id: Types.ObjectId;
  purpose: "activate" | "reset";
  userId: Types.ObjectId;
  digest: string;
  expiresAt: Date;
  usedAt?: Date | null;
  createdBy?: Types.ObjectId | null;
  createdAt: Date;
}

const setupTokenSchema = new Schema<ISetupToken>(
  {
    purpose: { type: String, enum: ["activate", "reset"], required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    digest: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    usedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "setupTokens", timestamps: { createdAt: true, updatedAt: false } }
);

setupTokenSchema.index({ userId: 1, purpose: 1, usedAt: 1 });

export const SetupToken: Model<ISetupToken> =
  mongoose.models.SetupToken ||
  mongoose.model<ISetupToken>("SetupToken", setupTokenSchema);
