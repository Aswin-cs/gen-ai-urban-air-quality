import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { logger } from "./logger";

export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "BAD_REQUEST"
  | "PAYLOAD_TOO_LARGE"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ApiErrorPayload {
  code: ApiErrorCode;
  message: string;
}

export function errorResponse(
  code: ApiErrorCode,
  message: string,
  status: number,
  options?: {
    extra?: Record<string, unknown>;
    headers?: HeadersInit;
  }
) {
  return NextResponse.json(
    {
      success: false,
      ...(options?.extra || {}),
      error: { code, message } satisfies ApiErrorPayload,
    },
    { status, headers: options?.headers }
  );
}

export async function requireAuthEmail(unauthorizedMessage = "Unauthorized.") {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.toLowerCase();
  if (!email) {
    return {
      email: null,
      session: null,
      response: errorResponse("UNAUTHORIZED", unauthorizedMessage, 401),
    };
  }
  return { email, session, response: null };
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export interface ApiErrorOptions {
  status?: number;
  code?: ApiErrorCode;
}

export function apiErrorResponse(
  context: string,
  error: unknown,
  fallback: string,
  options: ApiErrorOptions = {}
) {
  const status = options.status ?? 500;
  logger.error(`${context}:`, error);
  const safeMessage = status >= 500 ? fallback : getErrorMessage(error, fallback);
  const defaultCode: ApiErrorCode =
    status === 400 ? "BAD_REQUEST" : status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR";
  return errorResponse(options.code ?? defaultCode, safeMessage, status);
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return errorResponse(
    "RATE_LIMITED",
    "Too many requests. Please wait a moment before trying again.",
    429,
    {
      headers: {
        "Retry-After": String(Math.max(1, retryAfterSeconds)),
        "Cache-Control": "no-store",
      },
    }
  );
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

export async function parseBoundedJsonBody(
  req: Request,
  maxBytes: number,
  tooLargeMessage: string
): Promise<
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: ReturnType<typeof errorResponse> }
> {
  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > maxBytes) {
    return { ok: false, response: errorResponse("BAD_REQUEST", tooLargeMessage, 400) };
  }
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!isPlainRecord(parsed)) {
      return {
        ok: false,
        response: errorResponse("BAD_REQUEST", "Request body must be an object.", 400),
      };
    }
    return { ok: true, body: parsed };
  } catch {
    return { ok: false, response: errorResponse("BAD_REQUEST", "Invalid JSON body.", 400) };
  }
}
