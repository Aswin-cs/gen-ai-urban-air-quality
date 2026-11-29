"use client";

import { useCallback, useState, type Dispatch, type SetStateAction } from "react";
import { fetchCurrentOpenMeteoAq } from "@/lib/airQuality";
import { fetchAirQualityTelemetry, recalibrateAirPlanApi } from "@/lib/api";
import { DEFAULT_COORDS, STORAGE_KEYS } from "@/lib/constants";
import { logger } from "@/lib/logger";
import { playAiResponseSound } from "@/lib/sound";
import type { SupportedLanguage } from "@/lib/validation";
import type { AirPlan, HourlyTimelinePoint, Pollutants, UserProfileState } from "@/types/airPlan";

async function fetchFreshTelemetry(
  lat: number,
  lng: number,
  fallback: { aqi?: number; aqiScale?: "NAQI" | "US_AQI"; pollutants?: Pollutants }
) {
  let aqi = fallback.aqi;
  let aqiScale = fallback.aqiScale;
  let pollutants = fallback.pollutants;
  try {
    const aqJson = await fetchAirQualityTelemetry(lat, lng).catch(() => null);
    const aq = aqJson?.current || (await fetchCurrentOpenMeteoAq(lat, lng));
    if (aq && aq.usAqi != null) {
      aqi = aq.usAqi;
      aqiScale =
        aqJson?.source === "CPCB" || aq.scale === "NAQI" ? ("NAQI" as const) : ("US_AQI" as const);
      pollutants = {
        pm25: aq.pm25 ?? 0,
        pm10: aq.pm10 ?? 0,
        no2: aq.no2 ?? 0,
        ozone: aq.ozone,
        co: aq.co,
        so2: aq.so2,
      } satisfies Pollutants;
    }
  } catch (aqErr: unknown) {
    logger.warn("Live telemetry recheck failed, falling back to server telemetry:", aqErr);
  }
  return { aqi, aqiScale, pollutants };
}

function persistPlanLocally(data: AirPlan, profile: UserProfileState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.activePlan, JSON.stringify(data));
    localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(profile));
  } catch {
    // Ignore storage errors in restricted browser modes
  }
}

async function executeRecalibration(params: {
  activeLang: SupportedLanguage;
  userProfile: UserProfileState;
  hourlyTimeline: HourlyTimelinePoint[];
  refreshTimeline: (lat: number, lng: number) => Promise<void>;
  setUserProfile: Dispatch<SetStateAction<UserProfileState>>;
  setAiPlan: Dispatch<SetStateAction<AirPlan | null>>;
  isGuest?: boolean;
}) {
  const {
    activeLang,
    userProfile,
    hourlyTimeline,
    refreshTimeline,
    setUserProfile,
    setAiPlan,
    isGuest,
  } = params;
  const lat = userProfile.coords?.lat ?? DEFAULT_COORDS.lat;
  const lng = userProfile.coords?.lng ?? DEFAULT_COORDS.lng;
  const { aqi, aqiScale, pollutants } = await fetchFreshTelemetry(lat, lng, {
    aqi: userProfile.aqi,
    aqiScale: userProfile.aqiScale,
    pollutants: userProfile.pollutants,
  });
  const updatedProfile = { ...userProfile, aqi, aqiScale, pollutants };
  setUserProfile(updatedProfile);
  void refreshTimeline(lat, lng);

  const result = await recalibrateAirPlanApi(
    {
      location: updatedProfile.location,
      coords: updatedProfile.coords || { lat, lng },
      aqi,
      pollutants,
      hourlyForecast: hourlyTimeline.map((pt) => ({
        time: pt.time,
        us_aqi: pt.aqi,
        pm25: pt.pm25,
      })),
      householdProfile: updatedProfile.householdProfile,
      language: activeLang,
      evaluationType: "recalibration",
      refreshTelemetry: aqi == null,
    },
    Boolean(isGuest)
  );
  if (!result.success || !result.data) return;
  playAiResponseSound();
  setAiPlan(result.data);
  if (result.telemetry?.aqi != null) {
    updatedProfile.aqi = result.telemetry.aqi;
    updatedProfile.pollutants = result.telemetry.pollutants || updatedProfile.pollutants;
    setUserProfile({ ...updatedProfile });
  }
  persistPlanLocally(result.data, updatedProfile);
}

export function usePlanAutoUpdate(params: {
  language: SupportedLanguage;
  userProfile: UserProfileState;
  setUserProfile: Dispatch<SetStateAction<UserProfileState>>;
  setAiPlan: Dispatch<SetStateAction<AirPlan | null>>;
  isGuest?: boolean;
}) {
  const { language, userProfile, setUserProfile, setAiPlan, isGuest } = params;
  const [isRecalibrating, setIsRecalibrating] = useState(false);

  const handleRecalibratePlan = useCallback(
    async (
      hourlyTimeline: HourlyTimelinePoint[],
      refreshTimeline: (lat: number, lng: number) => Promise<void>,
      langOverride?: SupportedLanguage
    ) => {
      setIsRecalibrating(true);
      try {
        await executeRecalibration({
          activeLang: langOverride || language,
          userProfile,
          hourlyTimeline,
          refreshTimeline,
          setUserProfile,
          setAiPlan,
          isGuest,
        });
      } catch (e: unknown) {
        logger.warn("Recalibrate error:", e);
      } finally {
        setIsRecalibrating(false);
      }
    },
    [isGuest, language, userProfile, setUserProfile, setAiPlan]
  );

  return { isRecalibrating, handleRecalibratePlan };
}
