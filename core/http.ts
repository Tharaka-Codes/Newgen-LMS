import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import { badRequest, createRequestId, isAppError, isDuplicateKeyError } from "./errors";
import { assertTrustedOrigin } from "./csrf";

export function jsonOk<T>(data: T, status = 200, requestId?: string): NextResponse {
  const rid = requestId || createRequestId();
  return NextResponse.json(
    { ok: true, data, requestId: rid },
    {
      status,
      headers: {
        "x-request-id": rid,
        "cache-control": "no-store, private",
      },
    }
  );
}

export function jsonError(err: unknown, requestId?: string): NextResponse {
  const rid = requestId || createRequestId();

  if (isAppError(err)) {
    const headers: Record<string, string> = {
      "x-request-id": rid,
      "cache-control": "no-store, private",
    };
    if (err.retryAfterSeconds) {
      headers["retry-after"] = String(err.retryAfterSeconds);
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          fieldErrors: err.fieldErrors,
        },
        requestId: rid,
      },
      { status: err.status, headers }
    );
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of err.issues) {
      const path = issue.path.join(".") || "_root";
      if (!fieldErrors[path]) fieldErrors[path] = issue.message;
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please fix the highlighted fields.",
          fieldErrors,
        },
        requestId: rid,
      },
      {
        status: 422,
        headers: {
          "x-request-id": rid,
          "cache-control": "no-store, private",
        },
      }
    );
  }

  if (isDuplicateKeyError(err)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "CONFLICT",
          message: "A record with this unique value already exists.",
        },
        requestId: rid,
      },
      {
        status: 409,
        headers: {
          "x-request-id": rid,
          "cache-control": "no-store, private",
        },
      }
    );
  }

  console.error(`[api:${rid}] Unhandled error:`, err instanceof Error ? err.message : "unknown");
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Please try again.",
      },
      requestId: rid,
    },
    {
      status: 500,
      headers: {
        "x-request-id": rid,
        "cache-control": "no-store, private",
      },
    }
  );
}

export async function parseJsonBody<S extends z.ZodType>(
  request: Request,
  schema: S
): Promise<z.infer<S>> {
  assertTrustedOrigin(request);
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw badRequest("Expected application/json content type.");
  }
  const rawText = await request.text();
  if (rawText.length > 512_000) {
    throw badRequest("Request body is too large.");
  }
  let json: unknown;
  try { json = rawText ? JSON.parse(rawText) : {}; } catch { throw badRequest("Invalid JSON."); }
  return schema.parse(json);
}

export function csvResponse(filename: string, csvContent: string): NextResponse {
  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
      "cache-control": "no-store, private",
      "x-content-type-options": "nosniff",
    },
  });
}
