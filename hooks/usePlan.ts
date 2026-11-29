"use client";

import { useState } from "react";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import type { SavedTripPlanRecord } from "@/lib/api";
import type { SupportedLanguage } from "@/lib/validation";
import type { AirPlan, UserProfileState } from "@/types/airPlan";
import { usePlanAutoUpdate } from "./usePlanAutoUpdate";
import { usePlanFetch, type AiEvalMeta } from "./usePlanFetch";
import { usePlanProgress } from "./usePlanProgress";
import { useTripPlans } from "./useTripPlans";

/**
 * Coordinates the dashboard's primary data lifecycle: initial hydration from `/api/user/status`
 * and localStorage fallback, checklist progress syncing, manual/auto recalibration, and trip plans.
 */
export function usePlan(authStatus: "loading" | "authenticated" | "unauthenticated") {
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [language, setLanguage] = useState<SupportedLanguage>("en");
  const [userProfile, setUserProfile] = useState<UserProfileState>({ location: "" });
  const [aiPlan, setAiPlan] = useState<AirPlan | null>(null);
  const [aiEvalMeta, setAiEvalMeta] = useState<AiEvalMeta | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTripPlan, setActiveTripPlan] = useState<TripPlanPayload | null>(null);
  const [savedTripPlans, setSavedTripPlans] = useState<SavedTripPlanRecord[]>([]);
  const [openTripPlanId, setOpenTripPlanId] = useState<string | null>(null);

  const isGuest = authStatus !== "authenticated";
  const progress = usePlanProgress(isGuest);
  usePlanFetch({
    authStatus,
    setUserProfile,
    setAiPlan,
    setAiEvalMeta,
    setNeedsOnboarding,
    setIsLoading,
    setRoadmapCompleted: progress.setRoadmapCompleted,
    setCompletedChecklist: progress.setCompletedChecklist,
    setSavedTripPlans,
    setOpenTripPlanId,
    setActiveTripPlan,
  });

  const autoUpdate = usePlanAutoUpdate({
    language,
    userProfile,
    setUserProfile,
    setAiPlan,
    isGuest,
  });
  const tripPlans = useTripPlans({
    language,
    userProfile,
    setActiveTripPlan,
    setSavedTripPlans,
    openTripPlanId,
    setOpenTripPlanId,
  });

  return {
    needsOnboarding,
    language,
    setLanguage,
    userProfile,
    setUserProfile,
    aiPlan,
    aiEvalMeta,
    ...progress,
    isLoading,
    activeTripPlan,
    setActiveTripPlan,
    savedTripPlans,
    setSavedTripPlans,
    openTripPlanId,
    setOpenTripPlanId,
    ...autoUpdate,
    ...tripPlans,
  };
}
