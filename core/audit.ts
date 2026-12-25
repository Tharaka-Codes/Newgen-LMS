import mongoose, { Schema, type Model, type Types } from "mongoose";
import { connectDB } from "./db";

export interface IAuditEvent {
  actorUserId?: Types.ObjectId | null;
  actorRole?: string;
  organizationId?: Types.ObjectId | null;
  centerId?: Types.ObjectId | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome: "success" | "denied" | "error";
  requestId?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const auditEventSchema = new Schema<IAuditEvent>(
  {
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    actorRole: { type: String, default: "anonymous" },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
    centerId: { type: Schema.Types.ObjectId, ref: "Center", default: null },
    action: { type: String, required: true, trim: true },
    resourceType: { type: String, required: true, trim: true },
    resourceId: { type: String, default: "" },
    outcome: { type: String, enum: ["success", "denied", "error"], required: true },
    requestId: { type: String, default: "" },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { collection: "auditEvents", timestamps: { createdAt: true, updatedAt: false } }
);

auditEventSchema.index({ organizationId: 1, centerId: 1, createdAt: -1 });
auditEventSchema.index({ actorUserId: 1, createdAt: -1 });
auditEventSchema.index({ action: 1, createdAt: -1 });

export const AuditEvent: Model<IAuditEvent> =
  mongoose.models.AuditEvent ||
  mongoose.model<IAuditEvent>("AuditEvent", auditEventSchema);

const REDACTED_KEYS = new Set([
  "password",
  "passwordhash",
  "currentpassword",
  "newpassword",
  "confirmpassword",
  "token",
  "rawtoken",
  "tokendigst",
  "tokendigest",
  "setupcode",
  "cookie",
  "authorization",
  "secret",
]);

export function redactMetadata(input?: Record<string, unknown>): Record<string, unknown> {
  if (!input) return {};
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      result[key] = "[redacted]";
    } else if (typeof value === "string" && value.length > 200) {
      result[key] = `${value.slice(0, 200)}...`;
    } else {
      result[key] = value;
    }
  }
  return result;
}

export async function recordAudit(event: Omit<IAuditEvent, "createdAt">): Promise<void> {
  try {
    await connectDB();
    await AuditEvent.create({
      ...event,
      metadata: redactMetadata(event.metadata),
    });
  } catch {
    // Audit write failures should not crash user-facing responses,
    // though in production monitoring should alert on audit failures.
  }
}
