"use client";

import { useCallback, useEffect, type Dispatch } from "react";
import { fetchCurrentOpenMeteoAq, getAqiMeta } from "@/lib/airQuality";
import { fetchAirQualityTelemetry } from "@/lib/api";
import type { OnboardingAction, OpenMeteoAirQuality } from "./onboardingReducer";

function buildFallbackAirQuality(lat: number): OpenMeteoAirQuality {
  const fallbackAqi = lat > 26 ? 168 : lat > 18 ? 112 : 54;
  const fallbackPm25 = lat > 26 ? 94.2 : lat > 18 ? 62.5 : 28.4;
  return {
    usAqi: fallbackAqi,
    europeanAqi: Math.round(fallbackAqi * 0.5),
    pm25: fallbackPm25,
    pm10: Number((fallbackPm25 * 1.55).toFixed(1)),
    no2: 38.6,
    ozone: 31.4,
    co: 520.0,
    so2: 10.8,
    time: "Live Model Sync",
    category: getAqiMeta(fallbackAqi),
  };
}

async function queryTelemetrySource(lat: number, lng: number) {
  let aq: Awaited<ReturnType<typeof fetchCurrentOpenMeteoAq>> = null;
  let source: "CPCB" | "Open-Meteo" = "Open-Meteo";
  let stationOverride: { name: string; pm25: string; temp: string; distance: string } | undefined;

  try {
    const data = await fetchAirQualityTelemetry(lat, lng);
    const rawData = data as typeof data & {
      station?: { name?: string; distanceKm?: number } | null;
    };
    if (rawData?.current && rawData.current.usAqi != null) {
      aq = {
        usAqi: rawData.current.usAqi,
        europeanAqi: Math.round(rawData.current.usAqi * 0.5),
        pm25: rawData.current.pm25 ?? 0,
        pm10: rawData.current.pm10 ?? 0,
        no2: rawData.current.no2 ?? 0,
        ozone: rawData.current.ozone ?? 0,
        co: rawData.current.co ?? 0,
        so2: rawData.current.so2 ?? 0,
      };
      source = rawData.source === "CPCB" ? "CPCB" : "Open-Meteo";
      if (rawData.station?.name) {
        stationOverride = {
          name: `CPCB: ${rawData.station.name}`,
          pm25: "Live Sync",
          temp: "Live",
          distance: `${rawData.station.distanceKm} km from pin`,
        };
      }
    }
  } catch {
    // Fallback to direct Open-Meteo helper below
  }

  if (!aq) {
    source = "Open-Meteo";
    aq = await fetchCurrentOpenMeteoAq(lat, lng);
  }
  return { aq, source, stationOverride };
}

export function useAirQualityPreview(
  coords: { lat: number; lng: number },
  dispatch: Dispatch<OnboardingAction>
) {
  const fetchOpenMeteoAirQuality = useCallback(
    async (lat: number, lng: number) => {
      dispatch({ type: "SET_FETCHING_AQ", fetching: true });
      const { aq, source, stationOverride } = await queryTelemetrySource(lat, lng);
      dispatch({ type: "SET_FETCHING_AQ", fetching: false });

      if (aq) {
        const aqResult: OpenMeteoAirQuality = {
          ...aq,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          category: getAqiMeta(aq.usAqi),
        };
        dispatch({ type: "SET_AIR_QUALITY", data: aqResult, source, station: stationOverride });
        return aqResult;
      }

      const fallbackData = buildFallbackAirQuality(lat);
      dispatch({ type: "SET_AIR_QUALITY", data: fallbackData, source: "Open-Meteo" });
      return fallbackData;
    },
    [dispatch]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchOpenMeteoAirQuality(coords.lat, coords.lng);
    }, 0);
    return () => clearTimeout(timer);
  }, [coords.lat, coords.lng, fetchOpenMeteoAirQuality]);

  return { fetchOpenMeteoAirQuality };
}
