"use client";

import { useEffect, useReducer, useRef, type Dispatch } from "react";
import { fetchUserStatus } from "@/lib/api";
import { logger } from "@/lib/logger";
import {
  initialOnboardingState,
  onboardingReducer,
  type CommuteKey,
  type IndoorSetupKey,
  type OnboardingAction,
  type VulnerabilityKey,
} from "./onboardingReducer";
import { useAirQualityPreview } from "./useAirQualityPreview";
import { useLocationSearch } from "./useLocationSearch";
import { useOnboardingSubmit } from "./useOnboardingSubmit";

interface StoredHouseholdProfile {
  vulnerabilities?: VulnerabilityKey[];
  commute?: CommuteKey;
  indoorSetup?: IndoorSetupKey;
  windows?: {
    morning?: boolean;
    commute?: boolean;
    evening?: boolean;
    custom?: string;
    customList?: string[];
  };
}

function hydrateFromUserStatus(
  data: Awaited<ReturnType<typeof fetchUserStatus>>,
  dispatch: Dispatch<OnboardingAction>
) {
  if (!data.inDb || !data.onboardingCompleted || !data.hasAiEvaluation) return;
  const u = data.user;
  const hp = u?.householdProfile as StoredHouseholdProfile | undefined;
  dispatch({
    type: "HYDRATE_EXISTING_USER",
    locationQuery: u?.defaultLocation?.name,
    coords:
      typeof u?.defaultLocation?.lat === "number" && typeof u?.defaultLocation?.lng === "number"
        ? { lat: u.defaultLocation.lat, lng: u.defaultLocation.lng }
        : undefined,
    vulnerabilities: hp?.vulnerabilities,
    commute: hp?.commute,
    indoorSetup: hp?.indoorSetup,
    windows: hp?.windows
      ? {
          morning: hp.windows.morning ?? true,
          commute: hp.windows.commute ?? true,
          evening: hp.windows.evening ?? true,
          custom: hp.windows.custom || "",
          customList: Array.isArray(hp.windows.customList) ? hp.windows.customList : [],
        }
      : undefined,
  });
}

function useOnboardingStatusCheck(
  userEmail: string | null | undefined,
  authStatus: "loading" | "authenticated" | "unauthenticated",
  dispatch: Dispatch<OnboardingAction>
) {
  const hasLoadedStatusRef = useRef(false);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    async function checkStatus() {
      if (hasLoadedStatusRef.current) {
        if (isMounted) dispatch({ type: "SET_CHECKING_STATUS", checking: false });
        return;
      }
      if (authStatus === "authenticated" && userEmail) {
        try {
          const data = await fetchUserStatus(controller.signal);
          if (isMounted) {
            hasLoadedStatusRef.current = true;
            hydrateFromUserStatus(data, dispatch);
          }
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          logger.error("Failed to check user onboarding status:", err);
        }
      }
      if (isMounted && authStatus !== "loading") {
        dispatch({ type: "SET_CHECKING_STATUS", checking: false });
      }
    }

    if (authStatus === "authenticated") void checkStatus();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [userEmail, authStatus, dispatch]);
}

export function useOnboardingForm(params: {
  userEmail?: string | null;
  authStatus: "loading" | "authenticated" | "unauthenticated";
}) {
  const { userEmail, authStatus } = params;
  const [state, dispatch] = useReducer(onboardingReducer, initialOnboardingState);

  useOnboardingStatusCheck(userEmail, authStatus, dispatch);
  const { fetchOpenMeteoAirQuality } = useAirQualityPreview(state.coords, dispatch);
  const locationSearch = useLocationSearch(state.locationQuery, dispatch);
  const submit = useOnboardingSubmit({
    state,
    dispatch,
    userEmail,
    fetchOpenMeteoAirQuality,
  });

  return {
    state,
    dispatch,
    ...locationSearch,
    fetchOpenMeteoAirQuality,
    ...submit,
  };
}
