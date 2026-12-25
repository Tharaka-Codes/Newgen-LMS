import crypto from "crypto";

export type AppErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "BAD_REQUEST"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly fieldErrors?: Record<string, string>;
  readonly retryAfterSeconds?: number;

  constructor(options: {
    status: number;
    code: AppErrorCode;
    message: string;
    fieldErrors?: Record<string, string>;
    retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = "AppError";
    this.status = options.status;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function unauthorized(message = "Please sign in to continue."): AppError {
  return new AppError({ status: 401, code: "UNAUTHORIZED", message });
}

export function forbidden(message = "You do not have permission for this action."): AppError {
  return new AppError({ status: 403, code: "FORBIDDEN", message });
}

export function notFound(message = "Record not found."): AppError {
  return new AppError({ status: 404, code: "NOT_FOUND", message });
}

export function conflict(message = "This record was updated by someone else or already exists."): AppError {
  return new AppError({ status: 409, code: "CONFLICT", message });
}

export function badRequest(message = "Invalid request."): AppError {
  return new AppError({ status: 400, code: "BAD_REQUEST", message });
}

export function validationError(
  fieldErrors: Record<string, string>,
  message = "Please fix the highlighted fields."
): AppError {
  return new AppError({
    status: 422,
    code: "VALIDATION_ERROR",
    message,
    fieldErrors,
  });
}

export function rateLimited(retryAfterSeconds = 60): AppError {
  return new AppError({
    status: 429,
    code: "RATE_LIMITED",
    message: "Too many requests. Please wait a moment and try again.",
    retryAfterSeconds,
  });
}

export function createRequestId(): string {
  return crypto.randomBytes(8).toString("hex");
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

export function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}
