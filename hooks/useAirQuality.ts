"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAirQualityTelemetry } from "@/lib/api";
import { STORAGE_KEYS } from "@/lib/constants";
import { logger } from "@/lib/logger";
import type { HourlyTimelinePoint, Pollutants, UserProfileState } from "@/types/airPlan";

type AirQualityApiResponse = Awaited<ReturnType<typeof fetchAirQualityTelemetry>>;

function findTimelineStartIndex(
  current: NonNullable<AirQualityApiResponse["current"]>,
  times: string[]
): number {
  const rawTime = current.time;
  const currentIsoPrefix =
    typeof current.pm25 === "number" && typeof rawTime === "string" ? rawTime.slice(0, 13) : "";
  const idx = currentIsoPrefix ? times.findIndex((t) => t.startsWith(currentIsoPrefix)) : -1;
  if (idx >= 0) return idx;
  const nowMs = Date.now() - 30 * 60 * 1000;
  return Math.max(
    0,
    times.findIndex((t) => new Date(t).getTime() >= nowMs)
  );
}

function pickFixed(primary: number | undefined, secondary: number | undefined, fallback: number) {
  return Number((primary ?? secondary ?? fallback).toFixed(1));
}

function buildPoint(
  time: string,
  isNow: boolean,
  current: NonNullable<AirQualityApiResponse["current"]>,
  raw: { aqi?: number; pm25?: number; pm10?: number; scale?: "NAQI" | "US_AQI" }
): HourlyTimelinePoint {
  const label = isNow
    ? "Now"
    : new Date(time).toLocaleTimeString([], { hour: "numeric", hour12: true });
  const aqiVal = isNow ? current.usAqi : raw.aqi;
  return {
    time,
    label,
    aqi: Math.round(aqiVal ?? raw.aqi ?? 0),
    scale: isNow && current.usAqi != null ? raw.scale : "US_AQI",
    pm25: isNow ? pickFixed(current.pm25, raw.pm25, 0) : pickFixed(raw.pm25, undefined, 0),
    pm10: isNow ? pickFixed(current.pm10, raw.pm10, 0) : pickFixed(raw.pm10, undefined, 0),
    isNow,
  };
}

function buildTimelinePoints(data: AirQualityApiResponse): HourlyTimelinePoint[] {
  const current = data.current || {};
  const currentScale: "NAQI" | "US_AQI" =
    data.source === "CPCB" || current.scale === "NAQI" ? "NAQI" : "US_AQI";
  const times = data.hourly?.time || [];
  const aqis = data.hourly?.us_aqi || [];
  const pm25s = data.hourly?.pm2_5 || [];
  const pm10s = data.hourly?.pm10 || [];

  const startIdx = findTimelineStartIndex(current, times);
  const sliceEnd = Math.min(times.length, startIdx + 12);
  return times.slice(startIdx, sliceEnd).map((t, offset) => {
    const idx = startIdx + offset;
    return buildPoint(t, offset === 0, current, {
      aqi: aqis[idx],
      pm25: pm25s[idx],
      pm10: pm10s[idx],
      scale: currentScale,
    });
  });
}

function mergeTelemetryIntoProfile(
  prev: UserProfileState,
  current: NonNullable<AirQualityApiResponse["current"]>,
  nowPoint: HourlyTimelinePoint | undefined,
  synced: { aqi: number; scale: "NAQI" | "US_AQI" }
): UserProfileState {
  const pollutants: Pollutants = {
    ...prev.pollutants,
    pm25: pickFixed(current.pm25, nowPoint?.pm25, prev.pollutants?.pm25 ?? 0),
    pm10: pickFixed(current.pm10, nowPoint?.pm10, prev.pollutants?.pm10 ?? 0),
    no2: pickFixed(current.no2, prev.pollutants?.no2, 0),
  };
  const nextProfile = { ...prev, aqi: synced.aqi, aqiScale: synced.scale, pollutants };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(nextProfile));
    } catch {
      // Storage quota full or disabled
    }
  }
  return nextProfile;
}

function resolveSyncPayload(
  data: AirQualityApiResponse,
  points: HourlyTimelinePoint[]
): { aqi: number; scale: "NAQI" | "US_AQI" } | null {
  const current = data.current || {};
  const syncedAqi = current.usAqi != null ? Math.round(current.usAqi) : points[0]?.aqi;
  if (syncedAqi == null) return null;
  const currentScale: "NAQI" | "US_AQI" =
    data.source === "CPCB" || current.scale === "NAQI" ? "NAQI" : "US_AQI";
  return {
    aqi: syncedAqi,
    scale: current.usAqi != null ? currentScale : "US_AQI",
  };
}

export function useAirQuality(
  coords: { lat: number; lng: number } | undefined,
  onSyncProfileTelemetry: (updater: (prev: UserProfileState) => UserProfileState) => void
) {
  const [hourlyTimeline, setHourlyTimeline] = useState<HourlyTimelinePoint[]>([]);
  const [timelineMetric, setTimelineMetric] = useState<"aqi" | "pm25">("aqi");
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);
  const [isLoadingTimeline, setIsLoadingTimeline] = useState(false);
  const reqIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const liveTelemetrySyncedRef = useRef(false);
  const onSyncRef = useRef(onSyncProfileTelemetry);

  useEffect(() => {
    onSyncRef.current = onSyncProfileTelemetry;
  }, [onSyncProfileTelemetry]);

  const fetch12HrTimeline = useCallback(async (lat: number, lng: number) => {
    const reqId = ++reqIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoadingTimeline(true);

    try {
      const data = await fetchAirQualityTelemetry(lat, lng, controller.signal);
      if (reqId !== reqIdRef.current) return;
      const points = buildTimelinePoints(data);
      const synced = resolveSyncPayload(data, points);
      if (synced) {
        liveTelemetrySyncedRef.current = true;
        onSyncRef.current((prev) =>
          mergeTelemetryIntoProfile(prev, data.current || {}, points[0], synced)
        );
      }
      if (points.length > 0) setHourlyTimeline(points);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      logger.warn("Failed to fetch 12h timeline:", err);
    } finally {
      if (reqId === reqIdRef.current) setIsLoadingTimeline(false);
    }
  }, []);

  useEffect(() => {
    if (coords?.lat == null || coords?.lng == null) return;
    const timer = setTimeout(() => void fetch12HrTimeline(coords.lat, coords.lng), 0);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [coords?.lat, coords?.lng, fetch12HrTimeline]);

  return {
    hourlyTimeline,
    timelineMetric,
    setTimelineMetric,
    hoveredHourIdx,
    setHoveredHourIdx,
    isLoadingTimeline,
    fetch12HrTimeline,
    liveTelemetrySyncedRef,
  };
}
