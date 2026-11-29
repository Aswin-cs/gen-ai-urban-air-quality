"use client";

import { useEffect, type Dispatch, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import { fetchTripPlansApi, fetchUserStatus, type SavedTripPlanRecord } from "@/lib/api";
import { STORAGE_KEYS } from "@/lib/constants";
import { logger } from "@/lib/logger";
import type { AirPlan, UserProfileState } from "@/types/airPlan";

export interface AiEvalMeta {
  modelUsed?: string;
  updatedAt?: string;
  evaluationType?: string;
}

interface PlanFetchParams {
  authStatus: "loading" | "authenticated" | "unauthenticated";
  setUserProfile: Dispatch<SetStateAction<UserProfileState>>;
  setAiPlan: Dispatch<SetStateAction<AirPlan | null>>;
  setAiEvalMeta: Dispatch<SetStateAction<AiEvalMeta | null>>;
  setNeedsOnboarding: Dispatch<SetStateAction<boolean>>;
  setIsLoading: Dispatch<SetStateAction<boolean>>;
  setRoadmapCompleted: Dispatch<SetStateAction<Record<string, boolean>>>;
  setCompletedChecklist: Dispatch<SetStateAction<Record<string, boolean>>>;
  setSavedTripPlans: Dispatch<SetStateAction<SavedTripPlanRecord[]>>;
  setOpenTripPlanId: Dispatch<SetStateAction<string | null>>;
  setActiveTripPlan: Dispatch<SetStateAction<TripPlanPayload | null>>;
}

function unwrapAirPlan(raw: unknown): AirPlan | null {
  let candidate = raw;
  if (typeof candidate === "string") {
    try {
      candidate = JSON.parse(candidate);
    } catch {
      return null;
    }
  }
  if (!candidate || typeof candidate !== "object") return null;
  const wrapped = candidate as { data?: AirPlan } & AirPlan;
  if (wrapped.data && (wrapped.data.safeOutdoorWindow || wrapped.data.priorityAdvisory)) {
    return wrapped.data;
  }
  return wrapped;
}

function hydrateFromLocalStorage(
  setUserProfile: Dispatch<SetStateAction<UserProfileState>>,
  setAiPlan: Dispatch<SetStateAction<AirPlan | null>>
) {
  if (typeof window === "undefined") return;
  try {
    const savedProfile = localStorage.getItem(STORAGE_KEYS.userProfile);
    if (savedProfile) {
      const parsed = JSON.parse(savedProfile) as Partial<UserProfileState>;
      setUserProfile((prev) => ({
        ...prev,
        location: parsed.location || prev.location,
        coords: parsed.coords || prev.coords,
        aqi: parsed.aqi ?? prev.aqi,
        aqiScale: parsed.aqiScale ?? prev.aqiScale,
        pollutants: parsed.pollutants || prev.pollutants,
        householdProfile: parsed.householdProfile || prev.householdProfile,
      }));
    }
  } catch {
    // Ignore malformed or restricted localStorage profile
  }
  try {
    const savedPlan = localStorage.getItem(STORAGE_KEYS.activePlan);
    if (savedPlan) {
      const planObj = unwrapAirPlan(JSON.parse(savedPlan));
      if (planObj) setAiPlan(planObj);
    }
  } catch {
    // Ignore malformed or restricted localStorage plan
  }
}

type FetchedStatusUser = NonNullable<Awaited<ReturnType<typeof fetchUserStatus>>["user"]>;

function resolveEvalPollutants(
  evalTel: NonNullable<FetchedStatusUser["latestAiEvaluation"]>["telemetry"]
) {
  if (evalTel?.pm25 == null) return undefined;
  return {
    pm25: evalTel.pm25,
    pm10: evalTel.pm10 ?? 0,
    no2: evalTel.no2 ?? 0,
    ozone: evalTel.ozone,
    co: evalTel.co,
    so2: evalTel.so2,
  };
}

function buildResolvedUserProfile(user: FetchedStatusUser): UserProfileState {
  const evalTel = user.latestAiEvaluation?.telemetry;
  const locObj = user.defaultLocation;
  const coords = locObj?.lat && locObj?.lng ? { lat: locObj.lat, lng: locObj.lng } : undefined;
  return {
    location: locObj?.name || "",
    coords,
    aqi: evalTel?.aqi,
    aqiScale: evalTel?.scale,
    pollutants: resolveEvalPollutants(evalTel),
    householdProfile: user.householdProfile,
  };
}

function applyAuthenticatedUserStatus(
  user: NonNullable<Awaited<ReturnType<typeof fetchUserStatus>>["user"]>,
  setters: {
    setUserProfile: Dispatch<SetStateAction<UserProfileState>>;
    setAiEvalMeta: Dispatch<SetStateAction<AiEvalMeta | null>>;
    setRoadmapCompleted: Dispatch<SetStateAction<Record<string, boolean>>>;
    setCompletedChecklist: Dispatch<SetStateAction<Record<string, boolean>>>;
    setAiPlan: Dispatch<SetStateAction<AirPlan | null>>;
  }
) {
  const resolvedProfile = buildResolvedUserProfile(user);
  setters.setUserProfile((prev) => ({
    ...prev,
    location: resolvedProfile.location || prev.location,
    coords: resolvedProfile.coords || prev.coords,
    aqi: prev.aqi ?? resolvedProfile.aqi,
    aqiScale: prev.aqiScale ?? resolvedProfile.aqiScale,
    pollutants: prev.pollutants || resolvedProfile.pollutants,
    householdProfile: resolvedProfile.householdProfile || prev.householdProfile,
  }));
  if (user.latestAiEvaluation) {
    setters.setAiEvalMeta({
      modelUsed: user.latestAiEvaluation.modelUsed,
      updatedAt: user.latestAiEvaluation.updatedAt,
      evaluationType: user.latestAiEvaluation.evaluationType,
    });
    const dbProgress = user.latestAiEvaluation.progress;
    if (dbProgress?.roadmap) setters.setRoadmapCompleted(dbProgress.roadmap);
    if (dbProgress?.indoorChecklist) setters.setCompletedChecklist(dbProgress.indoorChecklist);
  }
  const plan = unwrapAirPlan(user.latestAiEvaluation?.aiPlan || user.aiPlan);
  if (plan) {
    setters.setAiPlan(plan);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.activePlan, JSON.stringify(plan));
      localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(resolvedProfile));
    }
  }
}

async function syncUserStatusFromApi(
  signal: AbortSignal,
  isActive: () => boolean,
  router: ReturnType<typeof useRouter>,
  params: Pick<
    PlanFetchParams,
    | "setUserProfile"
    | "setAiPlan"
    | "setAiEvalMeta"
    | "setNeedsOnboarding"
    | "setIsLoading"
    | "setRoadmapCompleted"
    | "setCompletedChecklist"
  >
) {
  const data = await fetchUserStatus(signal);
  if (!isActive()) return;
  if (!data.hasAiEvaluation || !data.user?.latestAiEvaluation) {
    if (typeof window !== "undefined") {
      localStorage.removeItem(STORAGE_KEYS.activePlan);
      localStorage.removeItem(STORAGE_KEYS.userProfile);
      localStorage.removeItem(STORAGE_KEYS.progress);
    }
    params.setAiPlan(null);
    params.setUserProfile({ location: "" });
    params.setNeedsOnboarding(true);
    params.setIsLoading(false);
    router.replace("/onboarding");
    return;
  }
  params.setNeedsOnboarding(false);
  if (data.user) applyAuthenticatedUserStatus(data.user, params);
}

function useTripPlansInitialFetch(params: PlanFetchParams) {
  const { authStatus, setSavedTripPlans, setOpenTripPlanId, setActiveTripPlan } = params;
  useEffect(() => {
    if (authStatus !== "authenticated") return;
    const controller = new AbortController();
    let active = true;
    (async () => {
      try {
        const data = await fetchTripPlansApi({ signal: controller.signal });
        if (!active || !data?.success) return;
        const list = Array.isArray(data.tripPlans)
          ? data.tripPlans
          : data.tripPlan
            ? [data.tripPlan]
            : [];
        setSavedTripPlans(list);
        if (list.length > 0) {
          setOpenTripPlanId(list[0]._id);
          setActiveTripPlan({
            destinations: list[0].destinations || [],
            startDate: list[0].startDate,
            startTime: list[0].startTime,
            endDate: list[0].endDate,
          });
        }
      } catch {
        // Ignore silent fetch / abort errors
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [authStatus, setSavedTripPlans, setOpenTripPlanId, setActiveTripPlan]);
}

function useUserStatusInitialFetch(params: PlanFetchParams) {
  const {
    authStatus,
    setUserProfile,
    setAiPlan,
    setAiEvalMeta,
    setNeedsOnboarding,
    setIsLoading,
    setRoadmapCompleted,
    setCompletedChecklist,
  } = params;
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      hydrateFromLocalStorage(setUserProfile, setAiPlan);
      if (authStatus !== "authenticated") {
        if (authStatus === "unauthenticated") setIsLoading(false);
        return;
      }
      try {
        await syncUserStatusFromApi(controller.signal, () => active, router, {
          setUserProfile,
          setAiPlan,
          setAiEvalMeta,
          setNeedsOnboarding,
          setIsLoading,
          setRoadmapCompleted,
          setCompletedChecklist,
        });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        logger.warn("Failed to load user status:", err);
      } finally {
        if (active) setIsLoading(false);
      }
    };
    const timer = setTimeout(() => void load(), 0);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    authStatus,
    router,
    setUserProfile,
    setAiPlan,
    setAiEvalMeta,
    setNeedsOnboarding,
    setIsLoading,
    setRoadmapCompleted,
    setCompletedChecklist,
  ]);
}

export function usePlanFetch(params: PlanFetchParams) {
  useUserStatusInitialFetch(params);
  useTripPlansInitialFetch(params);
}
