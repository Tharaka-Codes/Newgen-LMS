import mongoose, { Schema, type Model } from "mongoose";
import crypto from "crypto";
import { connectDB } from "./db";
import { rateLimited } from "./errors";

export interface IRateLimitBucket {
  keyHash: string;
  windowStart: Date;
  count: number;
  expiresAt: Date;
}

const rateLimitSchema = new Schema<IRateLimitBucket>(
  {
    keyHash: { type: String, required: true, unique: true },
    windowStart: { type: Date, required: true },
    count: { type: Number, required: true, default: 1 },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { collection: "rateLimitBuckets", timestamps: false }
);

export const RateLimitBucket: Model<IRateLimitBucket> =
  mongoose.models.RateLimitBucket ||
  mongoose.model<IRateLimitBucket>("RateLimitBucket", rateLimitSchema);

export async function enforceRateLimit(options: {
  bucket: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}): Promise<void> {
  await connectDB();

  const now = Date.now();
  const windowMs = options.windowSeconds * 1000;
  const windowStartMs = Math.floor(now / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs);
  const expiresAt = new Date(windowStartMs + windowMs + 5000);

  const keyHash = crypto
    .createHash("sha256")
    .update(`${options.bucket}:${options.identifier}:${windowStartMs}`)
    .digest("hex");

  const doc = await RateLimitBucket.findOneAndUpdate(
    { keyHash },
    {
      $inc: { count: 1 },
      $setOnInsert: { windowStart, expiresAt },
    },
    { upsert: true, returnDocument: "after" }
  ).lean();

  if (doc && doc.count > options.limit) {
    const retryAfter = Math.max(1, Math.ceil((windowStartMs + windowMs - now) / 1000));
    throw rateLimited(retryAfter);
  }
}
