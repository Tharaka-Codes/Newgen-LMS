import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getEnv } from "./env";
import { validationError } from "./errors";

const MAX_BCRYPT_BYTES = 72;

export function assertPasswordByteLength(password: string, field = "password"): void {
  const bytes = Buffer.byteLength(password, "utf8");
  if (bytes > MAX_BCRYPT_BYTES) {
    throw validationError({
      [field]: "Password is too long (maximum 72 bytes).",
    });
  }
}

export async function hashPassword(password: string): Promise<string> {
  assertPasswordByteLength(password);
  const env = getEnv();
  const cost = Math.max(10, env.BCRYPT_COST);
  return bcrypt.hash(password, cost);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) return false;
  if (Buffer.byteLength(password, "utf8") > MAX_BCRYPT_BYTES) return false;
  return bcrypt.compare(password, hash);
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function generateSetupCode(): string {
  // 12-char readable uppercase alphanumeric setup code with hyphen groups
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(12);
  let out = "";
  for (let i = 0; i < 12; i++) {
    out += alphabet[bytes[i] % alphabet.length];
    if (i === 3 || i === 7) out += "-";
  }
  return out;
}

export function digestToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function normalizeLogin(login: string): string {
  return login.trim().toLowerCase();
}
