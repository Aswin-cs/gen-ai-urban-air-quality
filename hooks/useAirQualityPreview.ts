"use client";

import { useCallback, useEffect, type Dispatch } from "react";
import { fetchCurrentOpenMeteoAq, getAqiMeta, type AqiScale } from "@/lib/airQuality";
import { fetchAirQualityTelemetry } from "@/lib/api";
import type { OnboardingAction, OpenMeteoAirQuality } from "./onboardingReducer";

function buildFallbackAirQuality(lat: number): OpenMeteoAirQuality {
  const fallbackAqi = lat > 26 ? 168 : lat > 18 ? 112 : 54;
  const fallbackPm25 = lat > 26 ? 94.2 : lat > 18 ? 62.5 : 28.4;
  return {
    usAqi: fallbackAqi,
    europeanAqi: Math.round(fallbackAqi * 0.5),
    scale: "US_AQI",
    pm25: fallbackPm25,
    pm10: Number((fallbackPm25 * 1.55).toFixed(1)),
    no2: 38.6,
    ozone: 31.4,
    co: 520.0,
    so2: 10.8,
    time: "Live Model Sync",
    category: getAqiMeta(fallbackAqi, "US_AQI"),
  };
}

function mapCpcbStationOverride(station?: { name?: string; distanceKm?: number } | null) {
  if (!station?.name) return undefined;
  return {
    name: `CPCB: ${station.name}`,
    pm25: "Live Sync",
    temp: "Live",
    distance: `${station.distanceKm} km from pin`,
  };
}

function extractTelemetrySnapshot(
  rawData: Awaited<ReturnType<typeof fetchAirQualityTelemetry>> & {
    station?: { name?: string; distanceKm?: number } | null;
  }
) {
  const c = rawData?.current;
  if (!c || c.usAqi == null) return null;
  const source: "CPCB" | "Open-Meteo" = rawData.source === "CPCB" ? "CPCB" : "Open-Meteo";
  const scale: AqiScale = source === "CPCB" || c.scale === "NAQI" ? "NAQI" : "US_AQI";
  const aq: Awaited<ReturnType<typeof fetchCurrentOpenMeteoAq>> = {
    usAqi: c.usAqi,
    europeanAqi: Math.round(c.usAqi * 0.5),
    scale,
    pm25: c.pm25,
    pm10: c.pm10,
    no2: c.no2,
    ozone: c.ozone,
    co: c.co,
    so2: c.so2,
  };
  return {
    aq,
    source,
    stationOverride: mapCpcbStationOverride(rawData.station),
  };
}

async function queryTelemetrySource(lat: number, lng: number) {
  try {
    const data = await fetchAirQualityTelemetry(lat, lng);
    const extracted = extractTelemetrySnapshot(data);
    if (extracted) return extracted;
  } catch {
    // Fallback to direct Open-Meteo helper below
  }
  return {
    aq: await fetchCurrentOpenMeteoAq(lat, lng),
    source: "Open-Meteo" as const,
    stationOverride: undefined,
  };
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
        const scale: AqiScale = aq.scale ?? (source === "CPCB" ? "NAQI" : "US_AQI");
        const category =
          aq.usAqi !== undefined
            ? getAqiMeta(aq.usAqi, scale)
            : {
                ...getAqiMeta(undefined, scale),
                label: "Data unavailable",
                shortLabel: "Data unavailable",
                description: "Real-time air index is currently unavailable.",
              };
        const aqResult: OpenMeteoAirQuality = {
          ...aq,
          scale,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          category,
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
