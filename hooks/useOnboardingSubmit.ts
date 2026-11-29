"use client";

import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { useRouter } from "next/navigation";
import { generateOnboardingPlanApi, saveOnboardingProfileApi } from "@/lib/api";
import { STORAGE_KEYS } from "@/lib/constants";
import { logger } from "@/lib/logger";
import { playAiResponseSound } from "@/lib/sound";
import type {
  OnboardingAction,
  OnboardingFormState,
  OpenMeteoAirQuality,
} from "./onboardingReducer";

function resolvePollutantsWithDefaults(aq: OpenMeteoAirQuality | null) {
  return {
    pm25: aq?.pm25 ?? 85,
    pm10: aq?.pm10 ?? 140,
    no2: aq?.no2 ?? 40,
    ozone: aq?.ozone ?? 30,
    co: aq?.co ?? 600,
  };
}

function buildPlanPayload(state: OnboardingFormState) {
  const customTrimmed = state.customWindowInput.trim();
  const hasNewCustom = Boolean(customTrimmed && !state.windows.customList.includes(customTrimmed));
  const customList = hasNewCustom
    ? [...state.windows.customList, customTrimmed]
    : state.windows.customList;

  return {
    location: state.locationQuery,
    coords: state.coords,
    aqi: state.airQualityData?.usAqi ?? 145,
    aqiScale: state.airQualityData?.scale,
    pollutants: resolvePollutantsWithDefaults(state.airQualityData),
    householdProfile: {
      vulnerabilities: state.vulnerabilities,
      commute: state.commute,
      indoorSetup: state.indoorSetup,
      windows: {
        ...state.windows,
        custom: customTrimmed || state.windows.custom,
        customList,
      },
    },
  };
}

async function generateAndPersistPlan(
  state: OnboardingFormState,
  userEmail: string | null | undefined
) {
  const planPayload = buildPlanPayload(state);
  let aiPlanData = null;
  let modelUsed = "";
  let rawResponse = "";

  try {
    const aiJson = await generateOnboardingPlanApi(
      {
        ...planPayload,
        evaluationType: "onboarding_air_plan",
      },
      !userEmail
    );
    if (aiJson.success && aiJson.data) {
      playAiResponseSound();
      aiPlanData = aiJson.data;
      modelUsed = aiJson.modelUsed || "";
      rawResponse = aiJson.rawText || "";
    }
  } catch (err: unknown) {
    logger.warn("AI plan generation notice (proceeding with calibrated fallback):", err);
  }

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(planPayload));
      if (aiPlanData) {
        localStorage.setItem(STORAGE_KEYS.activePlan, JSON.stringify(aiPlanData));
      }
    } catch {
      // Ignore storage errors in private/restricted browser modes
    }
  }

  if (userEmail) {
    try {
      await saveOnboardingProfileApi({
        locationQuery: state.locationQuery,
        coords: state.coords,
        householdProfile: planPayload.householdProfile,
        airQualityData: state.airQualityData,
        aiPlan: aiPlanData,
        modelUsed,
        rawResponse: aiPlanData || rawResponse,
        response: aiPlanData,
      });
    } catch (err: unknown) {
      logger.error("Failed to persist user profile to MongoDB:", err);
    }
  }
}

export function useOnboardingSubmit(params: {
  state: OnboardingFormState;
  dispatch: Dispatch<OnboardingAction>;
  userEmail?: string | null;
  fetchOpenMeteoAirQuality: (lat: number, lng: number) => Promise<OpenMeteoAirQuality>;
}) {
  const { state, dispatch, userEmail, fetchOpenMeteoAirQuality } = params;
  const router = useRouter();
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        dispatch({ type: "SET_SUBMITTING", submitting: false });
        dispatch({ type: "SET_ONBOARDING_SAVED", saved: false });
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      dispatch({ type: "SET_SUBMITTING", submitting: false });
    };
  }, [dispatch]);

  const handleNextStep = useCallback(async () => {
    try {
      if (!state.airQualityData) {
        await fetchOpenMeteoAirQuality(state.coords.lat, state.coords.lng);
      }
    } catch {
      // Safe fallback handled inside fetchOpenMeteoAirQuality
    } finally {
      dispatch({ type: "SET_STEP", step: 2 });
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [
    state.airQualityData,
    state.coords.lat,
    state.coords.lng,
    fetchOpenMeteoAirQuality,
    dispatch,
  ]);

  const handleGeneratePlan = useCallback(async () => {
    dispatch({ type: "SET_SUBMITTING", submitting: true });
    dispatch({ type: "SET_ONBOARDING_SAVED", saved: false });
    window.scrollTo({ top: 0, behavior: "smooth" });

    try {
      await generateAndPersistPlan(state, userEmail);
      dispatch({ type: "SET_ONBOARDING_SAVED", saved: true });
      redirectTimerRef.current = setTimeout(() => {
        dispatch({ type: "SET_SUBMITTING", submitting: false });
        router.push("/");
      }, 900);
    } catch (err: unknown) {
      logger.error("Failed during plan generation:", err);
      dispatch({ type: "SET_SUBMITTING", submitting: false });
      router.push("/");
    }
  }, [state, userEmail, router, dispatch]);

  return { handleNextStep, handleGeneratePlan };
}
