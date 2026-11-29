import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import AiEvaluation from "@/models/AiEvaluation";
import {
  generateWithGeminiFallback,
  AIR_PLAN_RESPONSE_SCHEMA,
  DEFAULT_SYSTEM_INSTRUCTION,
  buildVayuPulsePrompt,
} from "@/lib/gemini";
import { validateAiPlanPayload } from "@/lib/aiPlanValidation";
import { DEFAULT_COORDS, PLAN_FORCE_COOLDOWN_MS, PLAN_STALE_THRESHOLD_MS } from "@/lib/constants";
import { enforceDoNoHarmOnPlan } from "@/lib/doNoHarm";
import { fetchLiveTelemetry, type TelemetryData } from "@/lib/liveTelemetry";
import { logger } from "@/lib/logger";

export { PLAN_FORCE_COOLDOWN_MS, PLAN_STALE_THRESHOLD_MS, fetchLiveTelemetry, type TelemetryData };

interface StalePlanLocation {
  name?: string;
  lat?: number;
  lng?: number;
}

interface StalePlanEvaluation {
  _id?: unknown;
  updatedAt?: Date | string;
  createdAt?: Date | string;
  location?: StalePlanLocation;
  householdProfileSnapshot?: Record<string, unknown>;
}

export interface StalePlanUser {
  _id?: mongoose.Types.ObjectId;
  email?: string;
  latestAiEvaluation?: StalePlanEvaluation | mongoose.Types.ObjectId | string;
  defaultLocation?: StalePlanLocation;
  householdProfile?: Record<string, unknown>;
}

const DEFAULT_HOUSEHOLD_PROFILE = {
  vulnerabilities: ["children", "seniors"],
  commute: "two_wheeler",
  indoorSetup: "purifier",
  windows: { morning: true, commute: true, evening: true },
};

async function findLatestEvaluation(
  user: StalePlanUser,
  email: string
): Promise<StalePlanEvaluation | null> {
  const embedded = user.latestAiEvaluation;
  if (embedded && typeof embedded === "object" && "updatedAt" in embedded) {
    return embedded as StalePlanEvaluation;
  }
  if (embedded) {
    return (await AiEvaluation.findById(embedded).lean()) as StalePlanEvaluation | null;
  }
  return (await AiEvaluation.findOne({
    $or: [{ user: user._id as mongoose.Types.ObjectId }, { userEmail: email.toLowerCase() }],
  })
    .sort({ updatedAt: -1 })
    .lean()) as StalePlanEvaluation | null;
}

function getEvaluationTimestamp(evalDoc: StalePlanEvaluation | null): number {
  const raw = evalDoc?.updatedAt ?? evalDoc?.createdAt;
  return raw ? new Date(raw).getTime() : 0;
}

function checkUpdateSkipReason(
  latestEval: StalePlanEvaluation | null,
  ageMs: number,
  force: boolean
) {
  if (!latestEval) return null;
  if (force && ageMs < PLAN_FORCE_COOLDOWN_MS) {
    const cooldownRemainingSeconds = Math.max(
      1,
      Math.ceil((PLAN_FORCE_COOLDOWN_MS - ageMs) / 1000)
    );
    const minsLeft = Math.ceil(cooldownRemainingSeconds / 60);
    return {
      updated: false,
      reason: `Cooldown active (${minsLeft} min remaining before another forced update)`,
      evaluation: latestEval,
      cooldownRemainingSeconds,
    };
  }
  if (!force && ageMs < PLAN_STALE_THRESHOLD_MS) {
    const hoursLeft = ((PLAN_STALE_THRESHOLD_MS - ageMs) / (1000 * 60 * 60)).toFixed(1);
    return {
      updated: false,
      reason: `Plan is still fresh (${hoursLeft} hours remaining before 6h auto-update)`,
      evaluation: latestEval,
    };
  }
  return null;
}

function pickLocNum(a: number | undefined, b: number | undefined, fallback: number): number {
  if (a !== undefined) return a;
  return b !== undefined ? b : fallback;
}

function resolveRefreshContext(user: StalePlanUser, latestEval: StalePlanEvaluation | null) {
  const userLoc = user.defaultLocation ?? {};
  const evalLoc = (latestEval && latestEval.location) || {};
  const profile =
    user.householdProfile ||
    (latestEval && latestEval.householdProfileSnapshot) ||
    DEFAULT_HOUSEHOLD_PROFILE;
  return {
    lat: pickLocNum(userLoc.lat, evalLoc.lat, DEFAULT_COORDS.lat),
    lng: pickLocNum(userLoc.lng, evalLoc.lng, DEFAULT_COORDS.lng),
    locationName: userLoc.name || evalLoc.name || "Local Area",
    householdProfile: profile,
  };
}

function buildUpdateReasonLabel(
  latestEval: StalePlanEvaluation | null,
  ageMs: number,
  force: boolean
): string {
  if (!latestEval) return "No existing AiEvaluation found. Creating a new one using the API...";
  if (force) return "Force update requested";
  return `AiEvaluation is stale (> 6 hours old: ${(ageMs / (1000 * 60 * 60)).toFixed(1)}h)`;
}

interface ReplaceEvalParams {
  user: StalePlanUser;
  email: string;
  locationName: string;
  lat: number;
  lng: number;
  telemetry: TelemetryData;
  householdProfile: Record<string, unknown>;
  promptText: string;
  parsedJson: Record<string, unknown>;
  modelUsed: string;
  attempts: number;
}

async function replaceEvaluationDocument(params: ReplaceEvalParams): Promise<StalePlanEvaluation> {
  const userObjectId = params.user._id as mongoose.Types.ObjectId;
  const normalizedEmail = params.email.toLowerCase();
  const location = { name: params.locationName, lat: params.lat, lng: params.lng };
  await AiEvaluation.deleteMany({ $or: [{ user: userObjectId }, { userEmail: normalizedEmail }] });

  const newEval = await AiEvaluation.create({
    user: userObjectId,
    userEmail: normalizedEmail,
    evaluationType: "recalibration",
    location,
    telemetry: params.telemetry,
    householdProfileSnapshot: params.householdProfile,
    aiPlan: params.parsedJson,
    modelUsed: params.modelUsed,
    rawResponse: params.parsedJson,
    response: params.parsedJson,
    promptText: params.promptText,
    attempts: params.attempts,
    status: "active",
  });

  const dbUser = await User.findById(userObjectId);
  if (dbUser) {
    dbUser.latestAiEvaluation = newEval._id;
    dbUser.aiEvaluations = [newEval._id];
    dbUser.aiPlan = params.parsedJson;
    await dbUser.save();
  }

  logger.info(
    `[autoUpdatePlan] AI evaluation complete for ${params.email} using model: "${params.modelUsed}" (ID: ${newEval._id})`
  );
  return {
    _id: newEval._id,
    updatedAt: newEval.updatedAt,
    createdAt: newEval.createdAt,
    location,
    householdProfileSnapshot: params.householdProfile,
  };
}

/**
 * Checks a user's latest AiEvaluation. If it is older than 6 hours,
 * automatically generates a new plan with fresh air telemetry,
 * deletes the old evaluation documents for that user, and creates the new one.
 *
 * @param user Mongoose User document or user object with email and _id
 * @param force If true, updates regardless of age
 */
export async function checkAndUpdateStalePlan(
  user: StalePlanUser,
  force = false
): Promise<{
  updated: boolean;
  reason?: string;
  evaluation?: StalePlanEvaluation | null;
  cooldownRemainingSeconds?: number;
}> {
  if (!user || !user.email) return { updated: false, reason: "No user provided" };
  await connectToDatabase();

  const latestEval = await findLatestEvaluation(user, user.email);
  const ageMs = Date.now() - getEvaluationTimestamp(latestEval);
  const skipResult = checkUpdateSkipReason(latestEval, ageMs, force);
  if (skipResult) return skipResult;

  const { lat, lng, locationName, householdProfile } = resolveRefreshContext(user, latestEval);
  const telemetry = await fetchLiveTelemetry(lat, lng);
  logger.info(
    `[autoUpdatePlan] ${buildUpdateReasonLabel(latestEval, ageMs, force)} for ${user.email}...`
  );

  const promptText = buildVayuPulsePrompt({
    location: locationName,
    aqi: telemetry.aqi,
    pollutants: telemetry,
    hourlyForecast: telemetry.hourlyForecast,
    householdProfile,
  });

  const result = await generateWithGeminiFallback({
    prompt: promptText,
    systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
    responseSchema: AIR_PLAN_RESPONSE_SCHEMA,
  });
  if (!result.parsedJson || !validateAiPlanPayload(result.parsedJson).ok) {
    return { updated: false, reason: "Gemini returned off-schema plan output" };
  }

  const rawVulns = householdProfile?.vulnerabilities;
  const vulnerabilities = Array.isArray(rawVulns) ? (rawVulns as string[]) : undefined;
  const { plan: guardedPlan } = enforceDoNoHarmOnPlan(result.parsedJson, {
    baselinePm25: telemetry.pm25,
    hourlyForecast: telemetry.hourlyForecast,
    vulnerabilities,
  });

  const evaluation = await replaceEvaluationDocument({
    user,
    email: user.email,
    locationName,
    lat,
    lng,
    telemetry,
    householdProfile,
    promptText,
    parsedJson: guardedPlan,
    modelUsed: result.modelUsed,
    attempts: result.attempts,
  });

  return { updated: true, evaluation };
}

/**
 * Scans all users in the system and auto-updates evaluations older than 6 hours.
 */
export async function updateAllStalePlans(): Promise<{
  scanned: number;
  updated: number;
  errors: Array<{ email: string; error: string }>;
}> {
  await connectToDatabase();
  const users = await User.find({ onboardingCompleted: true });
  let updatedCount = 0;
  const errors: Array<{ email: string; error: string }> = [];

  for (const user of users) {
    try {
      const res = await checkAndUpdateStalePlan(user);
      if (res.updated) updatedCount++;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push({ email: user.email, error: msg });
    }
  }

  return { scanned: users.length, updated: updatedCount, errors };
}
