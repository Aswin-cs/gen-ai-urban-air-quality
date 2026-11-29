import { fetchNearestCpcbAq } from "@/lib/cpcb";

interface OpenMeteoCurrent {
  us_aqi?: number;
  european_aqi?: number;
  pm2_5?: number;
  pm10?: number;
  nitrogen_dioxide?: number;
  ozone?: number;
  carbon_monoxide?: number;
  sulphur_dioxide?: number;
  time?: string;
}

interface OpenMeteoHourly {
  time?: string[];
  us_aqi?: number[];
  pm2_5?: number[];
  pm10?: number[];
}

async function fetchOpenMeteoSnapshot(lat: number, lng: number) {
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&hourly=pm2_5,pm10,us_aqi&forecast_days=2&timezone=auto`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(
    () => null
  );
  if (!res || !res.ok) return null;
  try {
    return (await res.json()) as { current?: OpenMeteoCurrent; hourly?: OpenMeteoHourly };
  } catch {
    return null;
  }
}

function roundPollutant(primary: number | undefined, secondary: number | undefined): number {
  return Number((primary ?? secondary ?? 0).toFixed(1));
}

function formatStationMeta(
  cpcb: NonNullable<Awaited<ReturnType<typeof fetchNearestCpcbAq>>> | null
) {
  if (!cpcb) return null;
  return {
    name: cpcb.station,
    city: cpcb.city,
    state: cpcb.state,
    distanceKm: cpcb.distanceKm,
    lastUpdate: cpcb.lastUpdate,
  };
}

function buildCurrentAqSnapshot(
  cpcb: NonNullable<Awaited<ReturnType<typeof fetchNearestCpcbAq>>> | null,
  omCurrent: OpenMeteoCurrent
) {
  const resolvedAqi = cpcb ? cpcb.aqi : Math.round(Number(omCurrent.us_aqi ?? 100));
  const scale: "NAQI" | "US_AQI" = cpcb ? "NAQI" : "US_AQI";
  return {
    usAqi: resolvedAqi,
    scale,
    europeanAqi: Math.round(Number(omCurrent.european_aqi ?? resolvedAqi * 0.5)),
    pm25: roundPollutant(cpcb?.pm25, omCurrent.pm2_5),
    pm10: roundPollutant(cpcb?.pm10, omCurrent.pm10),
    no2: roundPollutant(cpcb?.no2, omCurrent.nitrogen_dioxide),
    ozone: roundPollutant(cpcb?.ozone, omCurrent.ozone),
    co: roundPollutant(cpcb?.co, omCurrent.carbon_monoxide),
    so2: roundPollutant(cpcb?.so2, omCurrent.sulphur_dioxide),
    time: typeof omCurrent.time === "string" ? omCurrent.time : "",
  };
}

async function fetchCombinedAirQualityUncached(lat: number, lng: number) {
  const [cpcb, omData] = await Promise.all([
    fetchNearestCpcbAq(lat, lng).catch(() => null),
    fetchOpenMeteoSnapshot(lat, lng),
  ]);
  if (!cpcb && !omData) return null;

  return {
    success: true,
    source: cpcb ? "CPCB" : "Open-Meteo",
    station: formatStationMeta(cpcb),
    current: buildCurrentAqSnapshot(cpcb, omData?.current ?? {}),
    hourly: omData?.hourly ?? {},
  };
}

type CombinedAirQualityResult = NonNullable<
  Awaited<ReturnType<typeof fetchCombinedAirQualityUncached>>
>;

const AQ_CACHE_TTL_MS = 10 * 60 * 1000;
const AQ_CACHE_MAX_ENTRIES = 200;
const aqCache = new Map<string, { value: CombinedAirQualityResult; expiresAt: number }>();
const inFlightRequests = new Map<string, Promise<CombinedAirQualityResult | null>>();

/** Clears the in-memory air quality cache and in-flight map (for tests). */
export function clearCache(): void {
  aqCache.clear();
  inFlightRequests.clear();
}

/**
 * Combines nearest CPCB ground station readings (when within range and configured) with
 * Open-Meteo current & 48-hour forecast data so pollution telemetry remains resilient.
 * Caches successful results in memory for 10 minutes and deduplicates concurrent requests.
 */
export async function fetchCombinedAirQuality(lat: number, lng: number) {
  const roundedLat = Number(lat.toFixed(2));
  const roundedLng = Number(lng.toFixed(2));
  const key = `${roundedLat.toFixed(2)},${roundedLng.toFixed(2)}`;
  const cached = aqCache.get(key);
  if (cached) {
    if (cached.expiresAt > Date.now()) {
      return cached.value;
    }
    aqCache.delete(key);
  }

  const pending = inFlightRequests.get(key);
  if (pending) return pending;

  const promise = fetchCombinedAirQualityUncached(roundedLat, roundedLng)
    .then((result) => {
      if (result) {
        if (aqCache.size >= AQ_CACHE_MAX_ENTRIES && !aqCache.has(key)) {
          const oldestKey = aqCache.keys().next().value;
          if (oldestKey !== undefined) {
            aqCache.delete(oldestKey);
          }
        }
        aqCache.set(key, { value: result, expiresAt: Date.now() + AQ_CACHE_TTL_MS });
      }
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}
