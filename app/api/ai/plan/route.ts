import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import AiEvaluation from "@/models/AiEvaluation";
import {
  AIR_PLAN_RESPONSE_SCHEMA,
  DEFAULT_SYSTEM_INSTRUCTION,
  buildVayuPulsePrompt,
  generateWithGeminiFallback,
} from "@/lib/gemini";
import { checkAndUpdateStalePlan } from "@/lib/autoUpdatePlan";
import { errorResponse } from "@/lib/apiAuth";
import { withAuthApiHandler } from "@/lib/apiHandler";
import { normalizeLanguage } from "@/lib/validation";
import { DEFAULT_COORDS, RATE_LIMITS } from "@/lib/constants";
import {
  persistGeneratedAiPlan,
  resolvePlanTelemetryInputs,
  validatePlanImageInput,
} from "@/lib/planService";

function sanitizeCoordinate(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  return Number.isFinite(num) && num >= min && num <= max ? num : fallback;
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

    const safeLat = sanitizeCoordinate(body.coords?.lat, -90, 90, DEFAULT_COORDS.lat);
    const safeLng = sanitizeCoordinate(body.coords?.lng, -180, 180, DEFAULT_COORDS.lng);
    const { resolvedAqi, resolvedPollutants, resolvedHourly } = await resolvePlanTelemetryInputs({
      lat: safeLat,
      lng: safeLng,
      aqi: body.aqi,
      pollutants: body.pollutants,
      hourlyForecast: body.hourlyForecast,
      refreshTelemetry: body.refreshTelemetry,
    });

    const promptText = buildVayuPulsePrompt({
      location: body.location,
      aqi: resolvedAqi,
      pollutants: resolvedPollutants,
      hourlyForecast: resolvedHourly,
      householdProfile: body.householdProfile,
      language: normalizeLanguage(body.language),
      customPrompt:
        typeof body.customPrompt === "string" ? body.customPrompt.slice(0, 1500) : undefined,
    });

    const result = await generateWithGeminiFallback({
      prompt: promptText,
      systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
      responseSchema: AIR_PLAN_RESPONSE_SCHEMA,
      image: body.image
        ? { data: body.image.data, mimeType: body.image.mimeType || "image/jpeg" }
        : undefined,
    });

    const evaluationId =
      auth.email && result.parsedJson
        ? await persistGeneratedAiPlan({
            userEmail: auth.email,
            location: body.location,
            safeLat,
            safeLng,
            evaluationType: body.evaluationType,
            resolvedAqi,
            resolvedPollutants,
            householdProfile: body.householdProfile,
            parsedJson: result.parsedJson,
            rawText: result.text,
            modelUsed: result.modelUsed,
            promptText,
            attempts: result.attempts,
          })
        : null;

    return NextResponse.json({
      success: true,
      data: result.parsedJson,
      telemetry: { aqi: resolvedAqi, pollutants: resolvedPollutants },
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
