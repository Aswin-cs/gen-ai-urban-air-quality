import { NextResponse } from "next/server";
import { parseBoundedJsonBody } from "@/lib/apiAuth";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { MAX_PROGRESS_BODY_BYTES, RATE_LIMITS } from "@/lib/constants";
import { saveUserPlanProgress } from "@/lib/planService";

/**
 * POST /api/ai/plan/progress
 * Saves the user's checked/unchecked Action Roadmap and Indoor Air Plan progress
 * onto their active AiEvaluation document in MongoDB.
 */
export const POST = withAuthApiHandler(
  {
    context: "Error saving progress in /api/ai/plan/progress",
    fallbackError: "Failed to save progress",
    unauthorizedMessage: "Unauthorized. Please sign in to save your progress.",
    rateLimit: {
      prefix: "plan-progress",
      limit: RATE_LIMITS.planProgress.limit,
      windowMs: RATE_LIMITS.planProgress.windowMs,
    },
  },
  async (req, auth) => {
    const parsed = await parseBoundedJsonBody(
      req,
      MAX_PROGRESS_BODY_BYTES,
      "Progress payload exceeds 32 KB limit."
    );
    if (!parsed.ok) return parsed.response;

    const result = await saveUserPlanProgress(
      auth.email,
      parsed.body.roadmap,
      parsed.body.indoorChecklist
    );
    if ("error" in result && result.error) return result.error;

    return NextResponse.json({ success: true, progress: result.progress });
  }
);
