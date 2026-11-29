import { NextResponse } from "next/server";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import connectToDatabase from "@/lib/mongodb";
import AiEvaluation from "@/models/AiEvaluation";
import TripPlan from "@/models/TripPlan";
import User from "@/models/User";

export const GET = withAuthApiHandler(
  {
    context: "Error in GET /api/user/export",
    fallbackError: "Failed to export user data.",
    unauthorizedMessage: "Unauthorized. Please sign in to export your data.",
    rateLimit: {
      prefix: "user-export",
      limit: RATE_LIMITS.userExport.limit,
      windowMs: RATE_LIMITS.userExport.windowMs,
    },
  },
  async (_req, auth) => {
    await connectToDatabase();

    const [userDoc, evaluations, tripPlans] = await Promise.all([
      User.findOne({ email: auth.email })
        .select(
          "name email defaultLocation householdProfile onboardingCompleted createdAt updatedAt -_id"
        )
        .lean(),
      AiEvaluation.find({ userEmail: auth.email })
        .select(
          "evaluationType location telemetry householdProfileSnapshot aiPlan progress modelUsed createdAt updatedAt -_id"
        )
        .sort({ updatedAt: -1 })
        .lean(),
      TripPlan.find({ userEmail: auth.email })
        .select(
          "destinations startDate startTime endDate language householdProfile plan progress modelUsed createdAt updatedAt -_id"
        )
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    return NextResponse.json(
      {
        exportedAt: new Date().toISOString(),
        user: userDoc ?? null,
        aiEvaluations: evaluations,
        tripPlans,
      },
      {
        headers: {
          "Cache-Control": "no-store",
          "Content-Disposition": 'attachment; filename="vayupulse-data.json"',
        },
      }
    );
  }
);
