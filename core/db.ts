import mongoose from "mongoose";
import { getEnv, getMongoUri } from "./env";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  uri: string | null;
}

declare global {
  var __newgenMongoose: MongooseCache | undefined;
}

const cache: MongooseCache =
  globalThis.__newgenMongoose ??
  (globalThis.__newgenMongoose = { conn: null, promise: null, uri: null });

export async function connectDB(): Promise<typeof mongoose> {
  const uri = getMongoUri();
  const env = getEnv();

  if (cache.conn && cache.uri === uri && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (cache.uri !== uri) {
    cache.conn = null;
    cache.promise = null;
    cache.uri = uri;
  }

  if (!cache.promise) {
    mongoose.set("strictQuery", true);
    mongoose.set("sanitizeFilter", false);

    cache.promise = mongoose
      .connect(uri, {
        dbName: env.MONGODB_DB,
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 10000,
      })
      .then((instance) => {
        cache.conn = instance;
        return instance;
      })
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }

  return cache.promise;
}

export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  cache.conn = null;
  cache.promise = null;
  cache.uri = null;
}

export function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id) && new mongoose.Types.ObjectId(id).toString() === id;
}

export function toObjectId(id: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(id);
}

/**
 * Executes a callback inside a MongoDB transaction when the deployment supports
 * replica-set transactions, falling back to direct execution otherwise.
 */
export async function withOptionalTransaction<T>(
  fn: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  await connectDB();
  let session: mongoose.ClientSession | null = null;
  try {
    session = await mongoose.startSession();
    let result: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result!;
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    const unsupported =
      message.includes("Transaction numbers are only allowed on a replica set") ||
      message.includes("does not support retryable writes") ||
      message.includes("standalone");
    if (unsupported) {
      return fn(null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
