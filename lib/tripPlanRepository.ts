import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import TripPlan, { type ITripPlanOutput } from "@/models/TripPlan";
import User from "@/models/User";
import { generateWithGeminiFallback } from "./gemini";
import { wrapUserData } from "./promptSecurity";
import { logger } from "./logger";
import { fetchPlaceForecast, sanitizeTripJsonText } from "./tripPlanService";
import {
  TRIP_PLAN_RESPONSE_SCHEMA,
  VAYUPULSE_PLANNER_SYSTEM_INSTRUCTION,
} from "./tripPlannerConfig";
import {
  enumerateDates,
  normalizeLanguage,
  validateKnownProgressIds,
  type TripDestinationInput,
} from "./validation";

async function resolveTripHouseholdProfile(
  email: string,
  bodyProfile: Record<string, unknown> | undefined
) {
  let resolvedProfile = bodyProfile;
  let dbUserId: mongoose.Types.ObjectId | undefined;
  try {
    await connectToDatabase();
    const dbUser = await User.findOne({ email }).select("_id householdProfile").lean();
    if (dbUser) {
      dbUserId = dbUser._id as mongoose.Types.ObjectId;
      if (dbUser.householdProfile && !resolvedProfile) {
        resolvedProfile = dbUser.householdProfile as Record<string, unknown>;
      }
    }
  } catch {
    // Continue with provided profile
  }
  return { resolvedProfile, dbUserId };
}

async function persistTripPlanDoc(params: {
  dbUserId?: mongoose.Types.ObjectId;
  email: string;
  destinations: TripDestinationInput[];
  startDate: string;
  startTime: string;
  endDate: string;
  language: ReturnType<typeof normalizeLanguage>;
  householdProfile?: Record<string, unknown>;
  forecastCoverage: { dates_with_forecast: string[]; dates_without_forecast: string[] };
  plan: ITripPlanOutput;
  modelUsed: string;
}) {
  if (!process.env.MONGODB_URI) return { savedTripPlanId: null, savedDoc: null };
  try {
    await connectToDatabase();
    const created = await TripPlan.create({
      user: params.dbUserId,
      userEmail: params.email,
      destinations: params.destinations,
      startDate: params.startDate,
      startTime: params.startTime,
      endDate: params.endDate,
      language: params.language,
      householdProfileSnapshot: params.householdProfile || {},
      forecastCoverage: params.forecastCoverage,
      plan: params.plan,
      modelUsed: params.modelUsed,
      status: "active",
    });
    const obj = created.toObject();
    return { savedTripPlanId: String(created._id), savedDoc: { ...obj, _id: String(obj._id) } };
  } catch (dbErr) {
    logger.error("Failed to persist TripPlan in MongoDB:", dbErr);
    return { savedTripPlanId: null, savedDoc: null };
  }
}

function buildTripPromptInput(params: {
  destinations: TripDestinationInput[];
  startDate: string;
  startTime: string;
  endDate: string;
  resolvedLang: ReturnType<typeof normalizeLanguage>;
  resolvedProfile?: Record<string, unknown>;
  forecast: Awaited<ReturnType<typeof fetchPlaceForecast>>;
  dates: string[];
}) {
  const datesWithForecast = Array.from(new Set(params.forecast.map((f) => f.date)));
  const datesWithoutForecast = params.dates.filter((d) => !datesWithForecast.includes(d));
  const p = params.resolvedProfile;
  return {
    places: params.destinations.map((d) => wrapUserData(d.name, 160)),
    start_date: params.startDate,
    start_time: params.startTime,
    end_date: params.endDate,
    end_time: null,
    language: params.resolvedLang,
    household_profile: p
      ? {
          vulnerabilities: p.vulnerabilities || [],
          travel_mode: p.commute ? wrapUserData(p.commute, 40) : null,
          indoor_setup: p.indoorSetup || null,
          routine_windows: p.windows || null,
        }
      : null,
    forecast_coverage: {
      dates_with_forecast: datesWithForecast,
      dates_without_forecast: datesWithoutForecast,
    },
    forecast: params.forecast,
  };
}

export async function generateTripPlanForUser(params: {
  email: string;
  destinations: TripDestinationInput[];
  startDate: string;
  startTime: string;
  endDate: string;
  bodyProfile?: Record<string, unknown>;
  language?: string;
}) {
  const { resolvedProfile, dbUserId } = await resolveTripHouseholdProfile(
    params.email,
    params.bodyProfile
  );
  const dates = enumerateDates(params.startDate, params.endDate);
  const forecast = (
    await Promise.all(params.destinations.map((d) => fetchPlaceForecast(d, dates)))
  ).flat();
  const resolvedLang = normalizeLanguage(params.language ?? "en");
  const inputPayload = buildTripPromptInput({
    destinations: params.destinations,
    startDate: params.startDate,
    startTime: params.startTime,
    endDate: params.endDate,
    resolvedLang,
    resolvedProfile,
    forecast,
    dates,
  });

  const result = await generateWithGeminiFallback({
    prompt: `Generate the VayuPulse Planner JSON for this trip/outdoor plan input:\n${JSON.stringify(inputPayload, null, 2)}`,
    systemInstruction: VAYUPULSE_PLANNER_SYSTEM_INSTRUCTION,
    responseSchema: TRIP_PLAN_RESPONSE_SCHEMA,
    temperature: 0.2,
    maxOutputTokens: 8192,
    responseMimeType: "application/json",
  });

  const parsedPlan = sanitizeTripJsonText(result.text || "");
  const saved = await persistTripPlanDoc({
    dbUserId,
    email: params.email,
    destinations: params.destinations,
    startDate: params.startDate,
    startTime: params.startTime,
    endDate: params.endDate,
    language: resolvedLang,
    householdProfile: resolvedProfile,
    forecastCoverage: inputPayload.forecast_coverage,
    plan: parsedPlan,
    modelUsed: result.modelUsed,
  });

  return {
    tripPlanId: saved.savedTripPlanId,
    tripPlan: saved.savedDoc,
    plan: parsedPlan,
    forecastCoverage: inputPayload.forecast_coverage,
    modelUsed: result.modelUsed,
  };
}

async function listPaginatedTripPlans(
  query: { userEmail: string; status: "active" },
  pageParam: string | null,
  limitParam: string | null
) {
  const page = Math.max(1, parseInt(pageParam || "1", 10) || 1);
  const limit = Math.min(10, Math.max(1, parseInt(limitParam || "3", 10) || 3));
  const projection = "_id destinations startDate startTime endDate plan.trip_summary.title";
  const [total, initial] = await Promise.all([
    TripPlan.countDocuments(query),
    TripPlan.find(query)
      .select(projection)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const shouldRefetch = safePage !== page && total > 0;
  const paginated = shouldRefetch
    ? await TripPlan.find(query)
        .select(projection)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * limit)
        .limit(limit)
        .lean()
    : initial;
  return {
    tripPlans: paginated,
    tripPlan: paginated[0] || null,
    page: safePage,
    limit,
    total,
    totalPages,
  };
}

/**
 * Fetches paginated (or full active list) trip plans belonging to the authenticated user.
 */
export async function listTripPlansForUser(
  email: string,
  pageParam: string | null,
  limitParam: string | null
) {
  if (!process.env.MONGODB_URI) {
    return { tripPlans: [], tripPlan: null, page: 1, limit: 3, total: 0, totalPages: 1 };
  }
  await connectToDatabase();
  const query = { userEmail: email, status: "active" as const };
  if (pageParam || limitParam) {
    return listPaginatedTripPlans(query, pageParam, limitParam);
  }
  const activeList = await TripPlan.find(query)
    .select("-householdProfileSnapshot -forecastCoverage -modelUsed")
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  return {
    tripPlans: activeList,
    tripPlan: activeList[0] || null,
    page: 1,
    limit: activeList.length || 1,
    total: activeList.length,
    totalPages: 1,
  };
}

/**
 * Persists checked roadmap step IDs and packing item labels for a saved TripPlan after
 * validating them against the plan's known items.
 */
export async function updateTripPlanProgress(params: {
  email: string;
  tripPlanId: string;
  roadmapSteps: unknown;
  packingItems: unknown;
}) {
  await connectToDatabase();
  const tripDoc = await TripPlan.findOne({
    _id: params.tripPlanId,
    userEmail: params.email,
    status: "active",
  });
  if (!tripDoc) return { notFound: true as const };

  const allowedRoadmapIds = new Set<string>();
  for (const phase of tripDoc.plan?.roadmap || []) {
    for (const step of phase.steps || []) {
      if (step.id) allowedRoadmapIds.add(step.id);
    }
  }
  const allowedPackingItems = new Set<string>(
    (tripDoc.plan?.packing_list || []).map((p) => p.item).filter(Boolean)
  );
  const roadmapCheck = validateKnownProgressIds(params.roadmapSteps, allowedRoadmapIds);
  if (!roadmapCheck.ok) return { badRequest: roadmapCheck.error };

  const packingCheck = validateKnownProgressIds(params.packingItems, allowedPackingItems);
  if (!packingCheck.ok) return { badRequest: packingCheck.error };

  tripDoc.progress = { roadmapSteps: roadmapCheck.ids, packingItems: packingCheck.ids };
  tripDoc.markModified("progress");
  await tripDoc.save();
  return { progress: tripDoc.progress };
}
