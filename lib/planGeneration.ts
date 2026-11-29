import { validateAiPlanPayload } from "@/lib/aiPlanValidation";
import { DEFAULT_COORDS } from "@/lib/constants";
import { enforceDoNoHarmOnPlan } from "@/lib/doNoHarm";
import { buildRuleBasedFallbackPlan } from "@/lib/fallbackPlan";
import {
  AIR_PLAN_RESPONSE_SCHEMA,
  DEFAULT_SYSTEM_INSTRUCTION,
  buildVayuPulsePrompt,
  generateWithGeminiFallback,
} from "@/lib/gemini";
import { logger } from "@/lib/logger";
import { resolvePlanTelemetryInputs, type PlanPollutantsInput } from "@/lib/planService";
import { normalizeLanguage, sanitizeHouseholdProfile, sanitizeTextField } from "@/lib/validation";

function sanitizeCoord(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  return Number.isFinite(num) && num >= min && num <= max ? num : fallback;
}

function parsePlanRequestInputs(body: Record<string, unknown>) {
  const coords = (body.coords ?? {}) as { lat?: unknown; lng?: unknown };
  const rawLocation = typeof body.location === "string" ? body.location : "";
  const rawCustom = typeof body.customPrompt === "string" ? body.customPrompt : "";
  const rawImage = body.image as { data?: string; mimeType?: string } | undefined;
  return {
    safeLat: sanitizeCoord(coords.lat, -90, 90, DEFAULT_COORDS.lat),
    safeLng: sanitizeCoord(coords.lng, -180, 180, DEFAULT_COORDS.lng),
    location: sanitizeTextField(rawLocation, 200, "") || undefined,
    customPrompt: sanitizeTextField(rawCustom, 1500, "") || undefined,
    scale: (body.scale === "NAQI" || body.scale === "US_AQI" ? body.scale : undefined) as
      "NAQI" | "US_AQI" | undefined,
    image: rawImage?.data
      ? { data: rawImage.data, mimeType: rawImage.mimeType || "image/jpeg" }
      : undefined,
    aqi: typeof body.aqi === "number" ? body.aqi : undefined,
    householdProfile: sanitizeHouseholdProfile(body.householdProfile),
  };
}

async function runGeminiOrFallback(params: {
  promptText: string;
  image?: { data: string; mimeType: string };
  fallbackInput: Parameters<typeof buildRuleBasedFallbackPlan>[0];
}) {
  if (process.env.GEMINI_API_KEY) {
    try {
      const candidate = await generateWithGeminiFallback({
        prompt: params.promptText,
        systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
        responseSchema: AIR_PLAN_RESPONSE_SCHEMA,
        image: params.image,
      });
      if (validateAiPlanPayload(candidate.parsedJson).ok) return candidate;
    } catch (err: unknown) {
      logger.warn("[PlanService] Gemini unavailable, using rule-based fallback:", err);
    }
  }
  const fallback = buildRuleBasedFallbackPlan(params.fallbackInput);
  return {
    text: JSON.stringify(fallback),
    parsedJson: fallback as Record<string, unknown>,
    modelUsed: "rule-based-fallback",
    attempts: 0,
  };
}

/**
 * Shared plan generation pipeline used by both authenticated and guest plan routes.
 */
export async function generateAirPlanCore(body: Record<string, unknown>) {
  const parsed = parsePlanRequestInputs(body);
  const { resolvedAqi, resolvedScale, resolvedPollutants, resolvedHourly } =
    await resolvePlanTelemetryInputs({
      lat: parsed.safeLat,
      lng: parsed.safeLng,
      aqi: parsed.aqi,
      scale: parsed.scale,
      pollutants: body.pollutants as PlanPollutantsInput | undefined,
      hourlyForecast: body.hourlyForecast as
        Array<{ time: string; us_aqi?: number; pm25?: number; ozone?: number }> | undefined,
      refreshTelemetry: Boolean(body.refreshTelemetry),
    });

  const promptText = buildVayuPulsePrompt({
    location: parsed.location,
    aqi: resolvedAqi,
    pollutants: resolvedPollutants,
    hourlyForecast: resolvedHourly,
    householdProfile: parsed.householdProfile,
    language: normalizeLanguage(body.language),
    customPrompt: parsed.customPrompt,
  });

  const rawResult = await runGeminiOrFallback({
    promptText,
    image: parsed.image,
    fallbackInput: {
      location: parsed.location,
      aqi: resolvedAqi,
      scale: resolvedScale,
      pollutants: resolvedPollutants,
      hourlyForecast: resolvedHourly,
      householdProfile: parsed.householdProfile,
    },
  });

  const guarded = rawResult.parsedJson
    ? enforceDoNoHarmOnPlan(rawResult.parsedJson, {
        baselinePm25: resolvedPollutants?.pm25,
        hourlyForecast: resolvedHourly,
        vulnerabilities: parsed.householdProfile?.vulnerabilities,
      })
    : null;

  const result = guarded
    ? { ...rawResult, parsedJson: guarded.plan as Record<string, unknown> }
    : rawResult;

  return { ...parsed, resolvedAqi, resolvedScale, resolvedPollutants, promptText, result };
}
