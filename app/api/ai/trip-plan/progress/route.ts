import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { errorResponse, parseBoundedJsonBody } from "@/lib/apiAuth";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { MAX_PROGRESS_BODY_BYTES, RATE_LIMITS } from "@/lib/constants";
import { updateTripPlanProgress } from "@/lib/tripPlanRepository";

/**
 * POST /api/ai/trip-plan/progress
 * Saves marked and unmarked selections for a TripPlan's 3-Phase Action Roadmap
 * and Packing Checklist onto the TripPlan document in MongoDB.
 */
export const POST = withAuthApiHandler(
  {
    context: "Error saving trip progress in /api/ai/trip-plan/progress",
    fallbackError: "Failed to save trip progress",
    unauthorizedMessage: "Unauthorized. Please sign in to save your trip progress.",
    rateLimit: {
      prefix: "trip-progress",
      limit: RATE_LIMITS.tripProgress.limit,
      windowMs: RATE_LIMITS.tripProgress.windowMs,
    },
  },
  async (req, auth) => {
    const parsed = await parseBoundedJsonBody(
      req,
      MAX_PROGRESS_BODY_BYTES,
      "Trip progress payload exceeds 32 KB limit."
    );
    if (!parsed.ok) return parsed.response;

    const { tripPlanId, roadmapSteps, packingItems } = parsed.body;
    if (
      !tripPlanId ||
      typeof tripPlanId !== "string" ||
      !mongoose.Types.ObjectId.isValid(tripPlanId)
    ) {
      return errorResponse("BAD_REQUEST", "Valid tripPlanId is required.", 400);
    }

    const result = await updateTripPlanProgress({
      email: auth.email,
      tripPlanId,
      roadmapSteps,
      packingItems,
    });
    if ("notFound" in result) return errorResponse("NOT_FOUND", "Trip plan not found.", 404);
    if ("badRequest" in result && result.badRequest) {
      return errorResponse("BAD_REQUEST", result.badRequest, 400);
    }

    return NextResponse.json({ success: true, progress: result.progress });
  }
);
