import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import AiEvaluation, { type IAiEvaluation } from "@/models/AiEvaluation";
import { checkAndUpdateStalePlan } from "@/lib/autoUpdatePlan";
import { logger } from "@/lib/logger";
import type { ValidatedOnboardingPayload } from "@/lib/onboardingValidation";

const DEFAULT_HOUSEHOLD_PROFILE = {
  vulnerabilities: ["children", "seniors"],
  commute: "two_wheeler",
  indoorSetup: "purifier",
  windows: { morning: true, commute: true, evening: true },
};

const EVAL_PROJECTION = "-promptText -rawResponse -response -attempts";

function buildSavedLocationEntry(
  locationData: { name: string; lat: number; lng: number },
  usAqi?: number
) {
  return {
    ...locationData,
    lastAqi: usAqi !== undefined ? usAqi : 100,
    savedAt: new Date(),
  };
}

function buildNewOnboardingUserDoc(params: {
  email: string;
  sessionUser?: { name?: string | null; image?: string | null };
  data: ValidatedOnboardingPayload;
  locationData: { name: string; lat: number; lng: number };
  savedLocationEntry: ReturnType<typeof buildSavedLocationEntry>;
}) {
  const userName = params.sessionUser?.name || "VayuPulse User";
  const userImage = params.sessionUser?.image || "";
  return User.create({
    name: userName,
    email: params.email,
    image: userImage,
    onboardingCompleted: true,
    defaultLocation: params.locationData,
    savedLocations: [params.savedLocationEntry],
    householdProfile: params.data.householdProfile || DEFAULT_HOUSEHOLD_PROFILE,
  });
}

async function upsertOnboardingUser(params: {
  email: string;
  sessionUser?: { name?: string | null; image?: string | null };
  data: ValidatedOnboardingPayload;
  locationData: { name: string; lat: number; lng: number };
}) {
  const { email, sessionUser, data, locationData } = params;
  const savedLocationEntry = buildSavedLocationEntry(locationData, data.airQualityData?.usAqi);
  const existing = await User.findOne({ email });
  if (!existing) return buildNewOnboardingUserDoc({ ...params, savedLocationEntry });

  existing.onboardingCompleted = true;
  existing.defaultLocation = locationData;
  existing.savedLocations = [...(existing.savedLocations || []).slice(-9), savedLocationEntry];
  if (data.householdProfile) existing.householdProfile = data.householdProfile;
  if (sessionUser?.image && !existing.image) existing.image = sessionUser.image;
  return existing;
}

async function replaceOnboardingEvaluation(params: {
  dbUser: NonNullable<Awaited<ReturnType<typeof User.findOne>>>;
  data: ValidatedOnboardingPayload;
  locationData: { name: string; lat: number; lng: number };
}): Promise<IAiEvaluation> {
  const { dbUser, data, locationData } = params;
  const aq = data.airQualityData;
  dbUser.aiPlan = data.aiPlan;
  await AiEvaluation.deleteMany({
    $or: [{ user: dbUser._id }, { userEmail: dbUser.email.toLowerCase() }],
  });

  // Do not persist untrusted rawResponse/promptText blobs from client onboarding requests
  const savedEval = await AiEvaluation.create({
    user: dbUser._id,
    userEmail: dbUser.email,
    evaluationType: "onboarding_air_plan",
    location: locationData,
    telemetry: {
      aqi: aq?.usAqi,
      scale: aq?.scale,
      pm25: aq?.pm25,
      pm10: aq?.pm10,
      no2: aq?.no2,
      ozone: aq?.ozone,
      co: aq?.co,
      so2: aq?.so2,
      category: aq?.category || "",
    },
    householdProfileSnapshot: data.householdProfile || dbUser.householdProfile,
    aiPlan: data.aiPlan,
    modelUsed: data.modelUsed,
    rawResponse: {},
    response: {},
    promptText: "",
    status: "active",
  });

  dbUser.latestAiEvaluation = savedEval._id;
  dbUser.aiEvaluations = [savedEval._id];
  logger.info(
    `[API /user/onboarding] AI evaluation complete for ${dbUser.email} using model: "${data.modelUsed}" (ID: ${savedEval._id})`
  );
  return savedEval;
}

export async function saveUserOnboardingProfile(params: {
  email: string;
  sessionUser?: { name?: string | null; image?: string | null };
  data: ValidatedOnboardingPayload;
}) {
  await connectToDatabase();
  const locationData = {
    name: params.data.locationName,
    lat: params.data.lat,
    lng: params.data.lng,
  };
  const dbUser = await upsertOnboardingUser({ ...params, locationData });
  const savedAiEvaluation = params.data.aiPlan
    ? await replaceOnboardingEvaluation({ dbUser, data: params.data, locationData })
    : null;

  await dbUser.save();
  return { dbUser, savedAiEvaluation };
}

function parseAiPlanIfString(rawPlan: unknown): unknown {
  if (typeof rawPlan !== "string") return rawPlan;
  try {
    return JSON.parse(rawPlan);
  } catch {
    return rawPlan;
  }
}

async function hydrateOrRefreshUserEval(
  email: string,
  dbUser: NonNullable<Awaited<ReturnType<typeof User.findOne>>>
) {
  let existingEval: unknown = dbUser.latestAiEvaluation;
  let fallbackEvalObj: { aiPlan?: unknown } | null = null;
  if (!existingEval) {
    const fallbackEval = await AiEvaluation.findOne({
      $or: [{ user: dbUser._id }, { userEmail: dbUser.email.toLowerCase() }],
    })
      .select(EVAL_PROJECTION)
      .sort({ updatedAt: -1 });
    if (fallbackEval) {
      dbUser.latestAiEvaluation = fallbackEval._id;
      dbUser.aiPlan = fallbackEval.aiPlan;
      await dbUser.save();
      existingEval = fallbackEval;
      fallbackEvalObj = fallbackEval.toObject() as { aiPlan?: unknown };
    }
  }
  if (!existingEval || !(await checkAndUpdateStalePlan(dbUser, false)).updated) {
    return { refreshedUser: null, fallbackEvalObj };
  }
  const refreshedUser = await User.findOne({ email })
    .populate({ path: "latestAiEvaluation", select: EVAL_PROJECTION })
    .lean();
  return { refreshedUser, fallbackEvalObj: null };
}

interface StatusUserDoc {
  _id?: unknown;
  name?: string;
  email?: string;
  image?: string;
  onboardingCompleted?: boolean;
  defaultLocation?: unknown;
  householdProfile?: unknown;
  aiPlan?: unknown;
  latestAiEvaluation?: unknown;
}

function formatUserStatusResponse(
  finalUser: StatusUserDoc | null,
  fallbackEvalObj: { aiPlan?: unknown } | null
) {
  const latestEvalDoc = (fallbackEvalObj ?? finalUser?.latestAiEvaluation ?? null) as {
    aiPlan?: unknown;
  } | null;
  const hasAiEvaluation = Boolean(latestEvalDoc);
  const rawPlan = hasAiEvaluation ? (latestEvalDoc?.aiPlan ?? finalUser?.aiPlan ?? null) : null;

  return {
    authenticated: true,
    inDb: Boolean(finalUser),
    onboardingCompleted: Boolean(finalUser?.onboardingCompleted) && hasAiEvaluation,
    hasAiEvaluation,
    user: finalUser
      ? {
          id: String(finalUser._id),
          name: finalUser.name,
          email: finalUser.email,
          image: finalUser.image,
          defaultLocation: finalUser.defaultLocation,
          householdProfile: finalUser.householdProfile,
          aiPlan: parseAiPlanIfString(rawPlan),
          latestAiEvaluation: latestEvalDoc,
        }
      : null,
  };
}

/**
 * Loads authenticated user profile, hydrated AI plan, and triggers lazy >6h stale plan
 * auto-recalibration while ensuring both onboardingCompleted and an AiEvaluation exist.
 */
export async function loadAuthenticatedUserStatus(email: string) {
  await connectToDatabase();
  const dbUser = await User.findOne({ email }).populate({
    path: "latestAiEvaluation",
    select: EVAL_PROJECTION,
  });

  let finalUser: StatusUserDoc | null = dbUser ? dbUser.toObject() : null;
  let fallbackEvalObj: { aiPlan?: unknown } | null = null;

  if (dbUser) {
    try {
      const synced = await hydrateOrRefreshUserEval(email, dbUser);
      if (synced.refreshedUser) finalUser = synced.refreshedUser as StatusUserDoc;
      fallbackEvalObj = synced.fallbackEvalObj;
    } catch (autoErr) {
      logger.warn("[status] Auto-update / create check error:", autoErr);
    }
  }

  return formatUserStatusResponse(finalUser, fallbackEvalObj);
}
