import mongoose from "mongoose";
import { env } from "@/core/config/env";

// Register all Mongoose models and schemas upfront to prevent MissingSchemaError during .populate()
import "@/modules/users/model";
import "@/modules/subjects/model";
import "@/modules/classes/model";
import "@/modules/exams/model";
import "@/modules/marks/model";
import "@/modules/attendance/model";
import "@/modules/analysis/model";
import "@/modules/announcements/model";
import "@/modules/centers/model";
import "@/modules/permissions/model";
import "@/modules/settings/model";
import "@/core/security/model";
import "@/core/auth/model";
import "@/core/audit/model";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  memoryServer?: unknown;
  usedMemoryFallback?: boolean;
  memorySeedPromise?: Promise<void> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache || {
  conn: null,
  promise: null,
};

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

function isDnsFailure(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code ?? "";
  return /ENOTFOUND|ESERVFAIL|EREFUSED|ETIMEOUT|querySrv/i.test(`${code} ${message}`);
}

async function connectPrimary(uri: string, opts: mongoose.ConnectOptions): Promise<typeof mongoose> {
  const timeout = process.env.NODE_ENV === "test" || process.env.VITEST ? 3000 : 6000;
  const connectOpts = { ...opts, serverSelectionTimeoutMS: timeout };

  try {
    return await mongoose.connect(uri, connectOpts);
  } catch (err) {
    // Public resolvers bypass local hotspot/ISP DNS failures for SRV records
    if (uri.startsWith("mongodb+srv://") && isDnsFailure(err)) {
      const dns = await import("node:dns");
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      return await mongoose.connect(uri, connectOpts);
    }
    throw err;
  }
}

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts: mongoose.ConnectOptions = {
      bufferCommands: false,
      maxPoolSize: 10,
    };

    cached.promise = (async () => {
      try {
        return await connectPrimary(env.MONGODB_URI, opts);
      } catch (err) {
        if (process.env.NODE_ENV === "production" && !process.env.VITEST) {
          throw err;
        }
        console.warn(
          "Direct MongoDB connection failed. Initializing MongoDB Memory Server fallback...",
          (err as Error).message
        );
        // Fallback for local development and testing
        cached.usedMemoryFallback = true;
        const { MongoMemoryServer } = await import("mongodb-memory-server");
        const mongod = await MongoMemoryServer.create();
        cached.memoryServer = mongod;
        const memoryUri = mongod.getUri();
        return await mongoose.connect(memoryUri, opts);
      }
    })();
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    cached.usedMemoryFallback = false;
    throw e;
  }

  const shouldAutoSeedFallback =
    cached.usedMemoryFallback &&
    process.env.NODE_ENV !== "test" &&
    !process.env.VITEST &&
    process.env.NEXT_PHASE !== "phase-production-build";

  if (shouldAutoSeedFallback) {
    if (!cached.memorySeedPromise) {
      cached.memorySeedPromise = (async () => {
        const count = await mongoose.connection.collection("users").countDocuments();
        if (count === 0) {
          const { runSeed } = await import("@/scripts/seed");
          await runSeed();
        }
      })().catch((seedErr) => {
        cached.memorySeedPromise = null;
        throw seedErr;
      });
    }
    await cached.memorySeedPromise;
  }

  return cached.conn;
}
