import { fetchNearestCpcbAq } from "@/lib/cpcb";
import { logger } from "@/lib/logger";

export interface TelemetryData {
  aqi: number;
  scale: "NAQI" | "US_AQI";
  pm25: number;
  pm10: number;
  no2: number;
  ozone: number;
  co: number;
  so2: number;
  hourlyForecast?: Array<{
    time: string;
    us_aqi?: number;
    pm25?: number;
    ozone?: number;
  }>;
}

interface OpenMeteoHourlyPayload {
  time?: string[];
  us_aqi?: number[];
  pm2_5?: number[];
  ozone?: number[];
}

interface OpenMeteoCurrentPayload {
  time?: string;
  us_aqi?: number;
  pm2_5?: number;
  pm10?: number;
  nitrogen_dioxide?: number;
  ozone?: number;
  carbon_monoxide?: number;
  sulphur_dioxide?: number;
}

function buildHourlyForecast(
  currentTime: unknown,
  hourly?: OpenMeteoHourlyPayload
): TelemetryData["hourlyForecast"] {
  const times = hourly?.time ?? [];
  const aqis = hourly?.us_aqi ?? [];
  const pm25s = hourly?.pm2_5 ?? [];
  const ozones = hourly?.ozone ?? [];
  const prefix = typeof currentTime === "string" ? currentTime.slice(0, 13) : "";
  const matchedIdx = times.findIndex((t) => t.startsWith(prefix));
  const startIdx = matchedIdx < 0 ? 0 : matchedIdx;

  return times.slice(startIdx, startIdx + 12).map((t, offset) => {
    const idx = startIdx + offset;
    return {
      time: t,
      us_aqi: aqis[idx] != null ? Math.round(aqis[idx]) : undefined,
      pm25: pm25s[idx] != null ? Number(pm25s[idx].toFixed(1)) : undefined,
      ozone: ozones[idx] != null ? Number(ozones[idx].toFixed(1)) : undefined,
    };
  });
}

function pickPollutant(
  cpcbVal: number | undefined,
  openMeteoVal: number | undefined,
  fallback: number
): number {
  return Number((cpcbVal ?? openMeteoVal ?? fallback).toFixed(1));
}

function buildFallbackTelemetry(lat: number): TelemetryData {
  const fallbackAqi = lat > 26 ? 168 : lat > 18 ? 112 : 54;
  const fallbackPm25 = lat > 26 ? 94.2 : lat > 18 ? 62.5 : 28.4;
  return {
    aqi: fallbackAqi,
    scale: "US_AQI",
    pm25: fallbackPm25,
    pm10: Number((fallbackPm25 * 1.55).toFixed(1)),
    no2: 38.6,
    ozone: 31.4,
    co: 520.0,
    so2: 10.8,
  };
}

function mapLiveTelemetry(
  cpcb: Awaited<ReturnType<typeof fetchNearestCpcbAq>>,
  data: { current?: OpenMeteoCurrentPayload; hourly?: OpenMeteoHourlyPayload },
  lat: number,
  lng: number
): TelemetryData {
  const current: OpenMeteoCurrentPayload = data.current || {};
  const telemetry: TelemetryData = {
    aqi: cpcb ? cpcb.aqi : Math.round(current.us_aqi ?? 145),
    scale: cpcb ? "NAQI" : "US_AQI",
    pm25: pickPollutant(cpcb?.pm25, current.pm2_5, 88),
    pm10: pickPollutant(cpcb?.pm10, current.pm10, 136),
    no2: pickPollutant(cpcb?.no2, current.nitrogen_dioxide, 44),
    ozone: pickPollutant(cpcb?.ozone, current.ozone, 36),
    co: pickPollutant(cpcb?.co, current.carbon_monoxide, 640),
    so2: pickPollutant(cpcb?.so2, current.sulphur_dioxide, 12),
    hourlyForecast: buildHourlyForecast(current.time, data.hourly),
  };
  const sourceLabel = cpcb ? `CPCB: ${cpcb.station}` : "Open-Meteo";
  logger.info(
    `[autoUpdatePlan] Rechecked live telemetry (${lat}, ${lng}) [${sourceLabel}]: AQI=${telemetry.aqi}, PM2.5=${telemetry.pm25} µg/m³`
  );
  return telemetry;
}

/**
 * Fetches fresh real-time telemetry (preferring official Indian CPCB ground stations
 * when within 35 km, paired with Open-Meteo 12h hourly forecast).
 */
export async function fetchLiveTelemetry(lat: number, lng: number): Promise<TelemetryData> {
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&hourly=pm2_5,us_aqi,ozone&forecast_days=2&timezone=auto`;
    const [cpcb, res] = await Promise.all([
      fetchNearestCpcbAq(lat, lng).catch(() => null),
      fetch(url, { cache: "no-store" }).catch(() => null),
    ]);
    if (res?.ok || cpcb) {
      const data = res?.ok ? await res.json() : {};
      return mapLiveTelemetry(cpcb, data, lat, lng);
    }
  } catch (err) {
    logger.warn("[autoUpdatePlan] Telemetry fetch error, using regional defaults:", err);
  }
  return buildFallbackTelemetry(lat);
}
