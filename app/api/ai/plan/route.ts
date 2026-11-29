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

function parseAqiScale(raw: unknown): "NAQI" | "US_AQI" | undefined {
  return raw === "NAQI" || raw === "US_AQI" ? raw : undefined;
}

function optionalString(raw: unknown): string | undefined {
  return typeof raw === "string" ? raw : undefined;
}

async function generateAndPersistPlan(body: Record<string, unknown>, userEmail?: string | null) {
  const coords = (body.coords ?? {}) as { lat?: unknown; lng?: unknown };
  const safeLat = sanitizeCoordinate(coords.lat, -90, 90, DEFAULT_COORDS.lat);
  const safeLng = sanitizeCoordinate(coords.lng, -180, 180, DEFAULT_COORDS.lng);
  const location = optionalString(body.location);
  const { resolvedAqi, resolvedScale, resolvedPollutants, resolvedHourly } =
    await resolvePlanTelemetryInputs({
      lat: safeLat,
      lng: safeLng,
      aqi: typeof body.aqi === "number" ? body.aqi : undefined,
      scale: parseAqiScale(body.scale ?? body.aqiScale),
      pollutants: body.pollutants as Parameters<typeof resolvePlanTelemetryInputs>[0]["pollutants"],
      hourlyForecast: body.hourlyForecast as Parameters<
        typeof resolvePlanTelemetryInputs
      >[0]["hourlyForecast"],
      refreshTelemetry: Boolean(body.refreshTelemetry),
    });

  const promptText = buildVayuPulsePrompt({
    location,
    aqi: resolvedAqi,
    pollutants: resolvedPollutants,
    hourlyForecast: resolvedHourly,
    householdProfile: body.householdProfile as Parameters<
      typeof buildVayuPulsePrompt
    >[0]["householdProfile"],
    language: normalizeLanguage(body.language),
    customPrompt: optionalString(body.customPrompt)?.slice(0, 1500),
  });

  const rawImage = body.image as { data?: string; mimeType?: string } | undefined;
  const result = await generateWithGeminiFallback({
    prompt: promptText,
    systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
    responseSchema: AIR_PLAN_RESPONSE_SCHEMA,
    image: rawImage?.data
      ? { data: rawImage.data, mimeType: rawImage.mimeType || "image/jpeg" }
      : undefined,
  });

  const evaluationId =
    userEmail && result.parsedJson
      ? await persistGeneratedAiPlan({
          userEmail,
          location,
          safeLat,
          safeLng,
          evaluationType: optionalString(body.evaluationType),
          resolvedAqi,
          resolvedScale,
          resolvedPollutants,
          householdProfile: body.householdProfile as Record<string, unknown> | undefined,
          parsedJson: result.parsedJson,
          rawText: result.text,
          modelUsed: result.modelUsed,
          promptText,
          attempts: result.attempts,
        })
      : null;

  return { resolvedAqi, resolvedScale, resolvedPollutants, result, evaluationId };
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
