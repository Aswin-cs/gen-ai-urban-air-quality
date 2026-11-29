import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiAuth";
import { withPublicApiHandler } from "@/lib/apiHandler";
import { MAX_GUEST_PLAN_BODY_BYTES, RATE_LIMITS } from "@/lib/constants";
import { generateAirPlanCore } from "@/lib/planGeneration";
import { validatePlanImageInput } from "@/lib/planService";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Public guest plan endpoint (`POST /api/ai/plan/guest`).
 * Reuses the same plan pipeline and validation as `/api/ai/plan` without DB persistence,
 * enforcing strict per-IP rate limiting (5 req/hour) and a 32 KB body size cap.
 */
export const POST = withPublicApiHandler(
  {
    context: "Guest AI plan generation error",
    fallbackError: "Failed to generate guest AI plan.",
    rateLimit: {
      prefix: "guest-plan",
      limit: RATE_LIMITS.guestPlan.limit,
      windowMs: RATE_LIMITS.guestPlan.windowMs,
    },
  },
  async (req) => {
    const contentLengthHeader = req.headers.get("content-length");
    if (contentLengthHeader !== null) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_GUEST_PLAN_BODY_BYTES) {
        return errorResponse(
          "PAYLOAD_TOO_LARGE",
          "Request body exceeds the 32 KB maximum size limit.",
          413
        );
      }
    }

    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_GUEST_PLAN_BODY_BYTES) {
      return errorResponse(
        "PAYLOAD_TOO_LARGE",
        "Request body exceeds the 32 KB maximum size limit.",
        413
      );
    }

    let body: unknown;
    try {
      body = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      return errorResponse("BAD_REQUEST", "Invalid JSON payload.", 400);
    }

    if (!isPlainObject(body)) {
      return errorResponse("BAD_REQUEST", "Request body must be a JSON object.", 400);
    }

    if (typeof body.location !== "string" || body.location.trim().length === 0) {
      return errorResponse("BAD_REQUEST", "A valid location string is required.", 400);
    }

    const imageError = validatePlanImageInput(
      body.image as { data?: string; mimeType?: string } | undefined
    );
    if (imageError) return imageError;

    const core = await generateAirPlanCore(body);
    return NextResponse.json(
      {
        success: true,
        data: core.result.parsedJson,
        telemetry: {
          aqi: core.resolvedAqi,
          scale: core.resolvedScale,
          pollutants: core.resolvedPollutants,
        },
        rawText: core.result.text,
        modelUsed: core.result.modelUsed,
        attempts: core.result.attempts,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
);
