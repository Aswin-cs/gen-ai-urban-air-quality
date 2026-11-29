import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import AiEvaluation from "@/models/AiEvaluation";
import { checkAndUpdateStalePlan } from "@/lib/autoUpdatePlan";
import { errorResponse } from "@/lib/apiAuth";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { RATE_LIMITS } from "@/lib/constants";
import { generateAirPlanCore } from "@/lib/planGeneration";
import { persistGeneratedAiPlan, validatePlanImageInput } from "@/lib/planService";

async function generateAndPersistPlan(body: Record<string, unknown>, userEmail?: string | null) {
  const core = await generateAirPlanCore(body);
  const { result } = core;

  const evaluationId =
    userEmail && result.parsedJson
      ? await persistGeneratedAiPlan({
          userEmail,
          location: core.location,
          safeLat: core.safeLat,
          safeLng: core.safeLng,
          evaluationType: typeof body.evaluationType === "string" ? body.evaluationType : undefined,
          resolvedAqi: core.resolvedAqi,
          resolvedScale: core.resolvedScale,
          resolvedPollutants: core.resolvedPollutants,
          householdProfile: core.householdProfile as unknown as Record<string, unknown> | undefined,
          parsedJson: result.parsedJson,
          rawText: result.text,
          modelUsed: result.modelUsed,
          promptText: core.promptText,
          attempts: result.attempts,
        })
      : null;

  return {
    resolvedAqi: core.resolvedAqi,
    resolvedScale: core.resolvedScale,
    resolvedPollutants: core.resolvedPollutants,
    result,
    evaluationId,
  };
}

export const POST = withAuthApiHandler(
  {
    context: "Gemini AI plan generation error",
    fallbackError: "Failed to generate AI plan with Gemini",
    unauthorizedMessage: "Unauthorized. Please sign in to generate an AI air plan.",
    rateLimit: {
      prefix: "plan",
      limit: RATE_LIMITS.plan.limit,
      windowMs: RATE_LIMITS.plan.windowMs,
    },
  },
  async (req, auth) => {
    const body = await req.json();
    const imageError = validatePlanImageInput(body.image);
    if (imageError) return imageError;

    const { resolvedAqi, resolvedScale, resolvedPollutants, result, evaluationId } =
      await generateAndPersistPlan(body, auth.email);

    return NextResponse.json({
      success: true,
      data: result.parsedJson,
      telemetry: { aqi: resolvedAqi, scale: resolvedScale, pollutants: resolvedPollutants },
      rawText: result.text,
      modelUsed: result.modelUsed,
      attempts: result.attempts,
      evaluationId,
    });
  }
);

export const GET = withAuthApiHandler(
  {
    context: "Error in GET /api/ai/plan",
    fallbackError: "Failed to fetch or generate AiEvaluation",
    unauthorizedMessage: "Unauthorized. Please sign in to access your AI evaluation.",
  },
  async (_req, auth) => {
    await connectToDatabase();
    let dbUser = await User.findOne({ email: auth.email }).populate("latestAiEvaluation");
    if (!dbUser) return errorResponse("NOT_FOUND", "User not found in database.", 404);

    const existingEval =
      dbUser.latestAiEvaluation ||
      (await AiEvaluation.findOne({
        $or: [{ user: dbUser._id }, { userEmail: dbUser.email.toLowerCase() }],
      }).sort({ updatedAt: -1 }));

    const noEvalFound = !existingEval;
    const updateResult = await checkAndUpdateStalePlan(dbUser, noEvalFound);
    if (updateResult.updated) {
      dbUser = await User.findOne({ email: auth.email }).populate("latestAiEvaluation");
    }

    const activeEval = dbUser?.latestAiEvaluation || updateResult.evaluation;
    return NextResponse.json({
      success: true,
      data: dbUser?.aiPlan || (activeEval as { aiPlan?: unknown } | null)?.aiPlan,
      evaluation: activeEval,
      createdNew: noEvalFound,
      autoUpdated: updateResult.updated,
    });
  }
);
