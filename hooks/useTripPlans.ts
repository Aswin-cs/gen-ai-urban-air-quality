"use client";

import { useCallback, useState, type Dispatch, type SetStateAction } from "react";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import { deleteTripPlanApi, generateTripPlanApi, type SavedTripPlanRecord } from "@/lib/api";
import { playAiResponseSound } from "@/lib/sound";
import type { SupportedLanguage } from "@/lib/validation";
import type { UserProfileState } from "@/types/airPlan";

async function createTripPlanRecord(
  plan: TripPlanPayload,
  householdProfile: UserProfileState["householdProfile"],
  language: SupportedLanguage
): Promise<SavedTripPlanRecord> {
  const data = await generateTripPlanApi({
    destinations: plan.destinations,
    startDate: plan.startDate,
    startTime: plan.startTime,
    endDate: plan.endDate,
    householdProfile,
    language,
  });
  playAiResponseSound();
  return (
    data.tripPlan || {
      _id: data.tripPlanId || `local-${Date.now()}`,
      destinations: plan.destinations,
      startDate: plan.startDate,
      startTime: plan.startTime,
      endDate: plan.endDate,
      plan: data.plan,
    }
  );
}

export function useTripPlans(params: {
  language: SupportedLanguage;
  userProfile: UserProfileState;
  setActiveTripPlan: Dispatch<SetStateAction<TripPlanPayload | null>>;
  setSavedTripPlans: Dispatch<SetStateAction<SavedTripPlanRecord[]>>;
  openTripPlanId: string | null;
  setOpenTripPlanId: Dispatch<SetStateAction<string | null>>;
}) {
  const {
    language,
    userProfile,
    setActiveTripPlan,
    setSavedTripPlans,
    openTripPlanId,
    setOpenTripPlanId,
  } = params;
  const [isGeneratingTripPlan, setIsGeneratingTripPlan] = useState(false);
  const [tripPlanError, setTripPlanError] = useState<string | null>(null);

  const submitTripPlan = useCallback(
    async (plan: TripPlanPayload) => {
      setActiveTripPlan(plan);
      setIsGeneratingTripPlan(true);
      setTripPlanError(null);
      try {
        const record = await createTripPlanRecord(plan, userProfile.householdProfile, language);
        setSavedTripPlans((prev) => [record, ...prev]);
        setOpenTripPlanId(record._id);
        return { ok: true as const };
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Failed to generate trip plan";
        setTripPlanError(errMsg);
        return { ok: false as const, error: errMsg };
      } finally {
        setIsGeneratingTripPlan(false);
      }
    },
    [
      language,
      userProfile.householdProfile,
      setActiveTripPlan,
      setSavedTripPlans,
      setOpenTripPlanId,
    ]
  );

  const deleteTripPlan = useCallback(
    async (idToDelete: string) => {
      setSavedTripPlans((prev) => prev.filter((p) => p._id !== idToDelete));
      if (openTripPlanId === idToDelete) {
        setOpenTripPlanId(null);
        setTripPlanError(null);
      }
      await deleteTripPlanApi(idToDelete).catch(() => {
        // Ignore background delete network failures
      });
    },
    [openTripPlanId, setSavedTripPlans, setOpenTripPlanId]
  );

  return { isGeneratingTripPlan, tripPlanError, setTripPlanError, submitTripPlan, deleteTripPlan };
}
