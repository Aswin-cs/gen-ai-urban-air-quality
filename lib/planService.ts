import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import AiEvaluation from "@/models/AiEvaluation";
import { fetchLiveTelemetry } from "@/lib/autoUpdatePlan";
import { errorResponse } from "@/lib/apiAuth";
import { DEFAULT_COORDS, MAX_UPLOAD_BASE64_LENGTH } from "@/lib/constants";
import {
  AIR_PLAN_RESPONSE_SCHEMA,
  DEFAULT_SYSTEM_INSTRUCTION,
  buildVayuPulsePrompt,
  generateWithGeminiFallback,
} from "@/lib/gemini";
import {
  isAllowedImageMime,
  normalizeLanguage,
  sanitizeHouseholdProfile,
  sanitizeTextField,
  validateProgressBooleanMap,
} from "@/lib/validation";
import { logger } from "@/lib/logger";

export interface PlanPollutantsInput {
  pm25?: number;
  pm10?: number;
  no2?: number;
  ozone?: number;
  co?: number;
  so2?: number;
}

export function validatePlanImageInput(image: { data?: string; mimeType?: string } | undefined) {
  if (!image || typeof image.data !== "string" || image.data.length === 0) return null;
  if (image.data.length > MAX_UPLOAD_BASE64_LENGTH) {
    return errorResponse(
      "BAD_REQUEST",
      "Uploaded image exceeds the 5 MB maximum file size limit.",
      400
    );
  }
  if (!isAllowedImageMime(image.mimeType)) {
    return errorResponse("BAD_REQUEST", "Unsupported image format.", 400);
  }
  return null;
}

function extractPollutantsFromTelemetry(
  live: Awaited<ReturnType<typeof fetchLiveTelemetry>>
): PlanPollutantsInput {
  return {
    pm25: live.pm25,
    pm10: live.pm10,
    no2: live.no2,
    ozone: live.ozone,
    co: live.co,
    so2: live.so2,
  };
}

function pickResolvedScale(
  requested: "NAQI" | "US_AQI" | undefined,
  liveScale: "NAQI" | "US_AQI",
  useLiveAqi: boolean
): "NAQI" | "US_AQI" {
  return useLiveAqi ? liveScale : (requested ?? liveScale);
}

export async function resolvePlanTelemetryInputs(params: {
  lat: number;
  lng: number;
  aqi?: number;
  scale?: "NAQI" | "US_AQI";
  pollutants?: PlanPollutantsInput;
  hourlyForecast?: Array<{ time: string; us_aqi?: number; pm25?: number; ozone?: number }>;
  refreshTelemetry?: boolean;
}) {
  const { lat, lng, refreshTelemetry } = params;
  const hasPollutants = Boolean(params.pollutants?.pm25);
  const hasHourly = Boolean(params.hourlyForecast?.length);
  const needsFetch =
    Boolean(refreshTelemetry) || params.aqi == null || !hasPollutants || !hasHourly;
  if (!needsFetch) {
    return {
      resolvedAqi: params.aqi,
      resolvedScale: params.scale,
      resolvedPollutants: params.pollutants,
      resolvedHourly: params.hourlyForecast,
    };
  }

  const live = await fetchLiveTelemetry(lat, lng);
  const useLiveAqi = Boolean(refreshTelemetry) || params.aqi == null;
  const useLivePollutants = Boolean(refreshTelemetry) || !hasPollutants;
  return {
    resolvedAqi: useLiveAqi ? live.aqi : params.aqi,
    resolvedScale: pickResolvedScale(params.scale, live.scale, useLiveAqi),
    resolvedPollutants: useLivePollutants
      ? extractPollutantsFromTelemetry(live)
      : params.pollutants,
    resolvedHourly: hasHourly ? params.hourlyForecast : live.hourlyForecast,
  };
}

const ALLOWED_EVAL_TYPES = [
  "onboarding_air_plan",
  "recalibration",
  "room_audit",
  "custom_prompt",
] as const;

function resolveEvaluationType(raw?: string) {
  return ALLOWED_EVAL_TYPES.find((t) => t === raw) ?? "recalibration";
}

interface PersistPlanParams {
  userEmail: string;
  location?: string;
  safeLat: number;
  safeLng: number;
  evaluationType?: string;
  resolvedAqi?: number;
  resolvedScale?: "NAQI" | "US_AQI";
  resolvedPollutants?: PlanPollutantsInput;
  householdProfile?: Record<string, unknown>;
  parsedJson: Record<string, unknown>;
  rawText: string;
  modelUsed: string;
  promptText: string;
  attempts: number;
}

function buildAiEvalDocumentData(
  dbUser: NonNullable<Awaited<ReturnType<typeof User.findOne>>>,
  params: PersistPlanParams
) {
  return {
    user: dbUser._id,
    userEmail: dbUser.email,
    evaluationType: resolveEvaluationType(params.evaluationType),
    location: {
      name: params.location || dbUser.defaultLocation?.name || "Local Area",
      lat: params.safeLat,
      lng: params.safeLng,
    },
    telemetry: {
      aqi: params.resolvedAqi,
      scale: params.resolvedScale,
      ...params.resolvedPollutants,
    },
    householdProfileSnapshot: params.householdProfile || dbUser.householdProfile,
    aiPlan: params.parsedJson,
    modelUsed: params.modelUsed,
    rawResponse: params.parsedJson || { text: params.rawText },
    response: params.parsedJson || { text: params.rawText },
    promptText: params.promptText,
    attempts: params.attempts,
    status: "active" as const,
  };
}

export async function persistGeneratedAiPlan(params: PersistPlanParams): Promise<string | null> {
  try {
    await connectToDatabase();
    const dbUser = await User.findOne({ email: params.userEmail });
    if (!dbUser) return null;

    await AiEvaluation.deleteMany({
      $or: [{ user: dbUser._id }, { userEmail: dbUser.email.toLowerCase() }],
    });
    const evalDoc = await AiEvaluation.create(buildAiEvalDocumentData(dbUser, params));

    if (params.location) {
      dbUser.defaultLocation = { name: params.location, lat: params.safeLat, lng: params.safeLng };
    }
    dbUser.latestAiEvaluation = evalDoc._id;
    dbUser.aiEvaluations = [evalDoc._id];
    dbUser.aiPlan = params.parsedJson;
    await dbUser.save();

    const savedId = evalDoc._id.toString();
    logger.info(
      `[API /ai/plan] AI evaluation complete for ${dbUser.email} using model: "${params.modelUsed}" (ID: ${savedId})`
    );
    return savedId;
  } catch (dbErr) {
    logger.warn("Could not attach evaluation to user session in /api/ai/plan:", dbErr);
    return null;
  }
}

function collectAllowedPlanIds(plan: {
  roadmap?: Array<{ phase?: string; steps?: Array<{ id?: string }> }>;
  indoor_air_plan?: { steps?: unknown[] };
}) {
  const allowedRoadmapIds = new Set<string>();
  for (const phaseGroup of plan.roadmap || []) {
    (phaseGroup.steps || []).forEach((step, idx) => {
      allowedRoadmapIds.add(step.id || `${phaseGroup.phase || "step"}-${idx}`);
    });
  }
  const allowedChecklistIds = new Set<string>(
    (plan.indoor_air_plan?.steps || []).map((_, idx) => `check-${idx}`)
  );
  return { allowedRoadmapIds, allowedChecklistIds };
}

async function findActiveEvaluationDoc(email: string) {
  const dbUser = await User.findOne({ email }).select("_id email latestAiEvaluation").lean();
  if (!dbUser) return { error: errorResponse("NOT_FOUND", "User not found.", 404) };

  const evalDoc = dbUser.latestAiEvaluation
    ? await AiEvaluation.findById(dbUser.latestAiEvaluation)
    : await AiEvaluation.findOne({
        $or: [{ user: dbUser._id }, { userEmail: dbUser.email.toLowerCase() }],
      }).sort({ updatedAt: -1 });
  if (!evalDoc) {
    return {
      error: errorResponse("NOT_FOUND", "No active AI evaluation found to save progress.", 404),
    };
  }
  return { evalDoc };
}

/**
 * Updates checklist completion maps (`roadmap` / `indoorChecklist`) on the user's active
 * AiEvaluation after validating keys against the plan's known step identifiers.
 */
export async function saveUserPlanProgress(
  email: string,
  roadmap: unknown,
  indoorChecklist: unknown
) {
  await connectToDatabase();
  const lookup = await findActiveEvaluationDoc(email);
  if ("error" in lookup && lookup.error) return { error: lookup.error };

  const { evalDoc } = lookup;
  const plan = (evalDoc.aiPlan ?? {}) as {
    roadmap?: Array<{ phase?: string; steps?: Array<{ id?: string }> }>;
    indoor_air_plan?: { steps?: unknown[] };
  };
  const { allowedRoadmapIds, allowedChecklistIds } = collectAllowedPlanIds(plan);
  const safeRoadmap = validateProgressBooleanMap(roadmap, allowedRoadmapIds);
  if (!safeRoadmap.ok) return { error: errorResponse("BAD_REQUEST", safeRoadmap.error, 400) };

  const safeChecklist = validateProgressBooleanMap(indoorChecklist, allowedChecklistIds);
  if (!safeChecklist.ok) return { error: errorResponse("BAD_REQUEST", safeChecklist.error, 400) };

  const prevProgress = evalDoc.progress ?? {};
  evalDoc.progress = {
    roadmap: safeRoadmap.value ?? prevProgress.roadmap ?? {},
    indoorChecklist: safeChecklist.value ?? prevProgress.indoorChecklist ?? {},
  };
  evalDoc.markModified("progress");
  await evalDoc.save();
  return { progress: evalDoc.progress };
}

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

  const result = await generateWithGeminiFallback({
    prompt: promptText,
    systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
    responseSchema: AIR_PLAN_RESPONSE_SCHEMA,
    image: parsed.image,
  });

  return { ...parsed, resolvedAqi, resolvedScale, resolvedPollutants, promptText, result };
}
