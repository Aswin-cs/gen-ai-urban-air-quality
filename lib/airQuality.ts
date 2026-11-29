import {
  AQI_BANDS,
  HAZARDOUS_AQI_META,
  HERO_RISK_META,
  LOADING_AQI_META,
  NAQI_BANDS,
  SEVERE_NAQI_META,
  formatAqiScaleLabel,
  type AqiMeta,
  type AqiScale,
  type HeroRiskMeta,
} from "./airQualityConstants";

export { formatAqiScaleLabel, type AqiMeta, type AqiScale, type HeroRiskMeta };

export function getAqiMeta(aqi?: number, scale: AqiScale = "US_AQI"): AqiMeta {
  if (aqi === undefined || Number.isNaN(aqi)) return LOADING_AQI_META;
  if (scale === "NAQI") {
    const band = NAQI_BANDS.find((entry) => aqi <= entry.maxAqi);
    return band ? band.meta : SEVERE_NAQI_META;
  }
  const band = AQI_BANDS.find((entry) => aqi <= entry.maxAqi);
  return band ? band.meta : HAZARDOUS_AQI_META;
}

const RISK_LEVEL_LIST = ["low", "moderate", "high", "severe"] as const;

function resolveRiskLevel(
  riskLevel?: string,
  aqi?: number,
  scale: AqiScale = "US_AQI"
): HeroRiskMeta["level"] {
  const matched = RISK_LEVEL_LIST.find((level) => level === riskLevel);
  if (matched) return matched;
  if (aqi == null || Number.isNaN(aqi)) return "moderate";
  if (scale === "NAQI") {
    if (aqi <= 100) return "low";
    if (aqi <= 200) return "moderate";
    return aqi <= 300 ? "high" : "severe";
  }
  if (aqi <= 50) return "low";
  if (aqi <= 100) return "moderate";
  return aqi <= 200 ? "high" : "severe";
}

/**
 * Normalizes the 4-tier Hero Risk Banner levels ("low" | "moderate" | "high" | "severe")
 * using scale-aware thresholds ("NAQI" vs "US_AQI") when no explicit risk level is set.
 */
export function getHeroRiskMeta(
  riskLevel?: string,
  aqi?: number,
  scale: AqiScale = "US_AQI"
): HeroRiskMeta {
  return HERO_RISK_META[resolveRiskLevel(riskLevel, aqi, scale)];
}

/**
 * Converts 24-hour "HH:MM" tokens (including ranges like "16:00 - 17:00")
 * into 12-hour AM/PM format (e.g. "4:00 PM - 5:00 PM").
 * Strings that already contain AM/PM are preserved as-is.
 */
export function formatTimeTo12Hour(input?: string | null): string {
  if (!input || typeof input !== "string") return "";
  return input.replace(
    /\b([01]?\d|2[0-3]):([0-5]\d)(?!\s*(?:AM|PM|am|pm))\b/g,
    (_, hStr: string, mStr: string) => {
      const hour24 = parseInt(hStr, 10);
      const period = hour24 >= 12 ? "PM" : "AM";
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return `${hour12}:${mStr} ${period}`;
    }
  );
}

export interface CurrentOpenMeteoAq {
  usAqi?: number;
  europeanAqi?: number;
  scale?: AqiScale;
  pm25?: number;
  pm10?: number;
  no2?: number;
  ozone?: number;
  co?: number;
  so2?: number;
}

const AQ_CACHE_TTL_MS = 5 * 60 * 1000;
const AQ_CACHE_MAX_ENTRIES = 100;
const aqCache = new Map<string, { data: CurrentOpenMeteoAq; expiresAt: number }>();
const aqInFlight = new Map<string, Promise<CurrentOpenMeteoAq | null>>();

function parseOptionalInt(val: unknown): number | undefined {
  return typeof val === "number" && Number.isFinite(val) ? Math.round(val) : undefined;
}

function parseOptionalMetric(val: unknown): number | undefined {
  return typeof val === "number" && Number.isFinite(val) ? Number(val.toFixed(1)) : undefined;
}

async function loadFreshOpenMeteoAq(
  lat: number,
  lng: number,
  cacheKey: string
): Promise<CurrentOpenMeteoAq | null> {
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    const c = data?.current || {};
    const usAqi = parseOptionalInt(c.us_aqi);
    const parsed: CurrentOpenMeteoAq = {
      usAqi,
      europeanAqi: parseOptionalInt(c.european_aqi),
      scale: usAqi !== undefined ? "US_AQI" : undefined,
      pm25: parseOptionalMetric(c.pm2_5),
      pm10: parseOptionalMetric(c.pm10),
      no2: parseOptionalMetric(c.nitrogen_dioxide),
      ozone: parseOptionalMetric(c.ozone),
      co: parseOptionalMetric(c.carbon_monoxide),
      so2: parseOptionalMetric(c.sulphur_dioxide),
    };
    if (aqCache.size >= AQ_CACHE_MAX_ENTRIES) {
      const oldestKey = aqCache.keys().next().value;
      if (oldestKey) aqCache.delete(oldestKey);
    }
    aqCache.set(cacheKey, { data: parsed, expiresAt: Date.now() + AQ_CACHE_TTL_MS });
    return parsed;
  } catch {
    return null;
  } finally {
    aqInFlight.delete(cacheKey);
  }
}

export async function fetchCurrentOpenMeteoAq(
  lat: number,
  lng: number
): Promise<CurrentOpenMeteoAq | null> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = aqCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const pending = aqInFlight.get(key);
  if (pending) return pending;

  const request = loadFreshOpenMeteoAq(lat, lng, key);
  aqInFlight.set(key, request);
  return request;
}

export interface OsmSearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    suburb?: string;
    neighbourhood?: string;
    locality?: string;
    residential?: string;
    subdistrict?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state_district?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
}

export function formatOsmPlaceShortName(item: Pick<OsmSearchResult, "display_name" | "address">) {
  const addr = item.address ?? {};
  const primary =
    [
      addr.suburb,
      addr.neighbourhood,
      addr.locality,
      addr.residential,
      addr.city,
      addr.town,
      addr.village,
    ].find(Boolean) || item.display_name.split(",")[0].trim();
  const secondary = [addr.city, addr.state, addr.country].find(Boolean) || "";
  if (secondary && secondary.toLowerCase() !== primary.toLowerCase()) {
    return `${primary}, ${secondary}`;
  }
  return primary;
}

export async function searchOsmPlaces(
  query: string,
  countryCode?: string
): Promise<OsmSearchResult[]> {
  try {
    const cc = countryCode ? `&countrycodes=${countryCode}` : "";
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        query
      )}${cc}&limit=6&addressdetails=1`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return [];
    return (await res.json()) || [];
  } catch {
    return [];
  }
}

export async function reverseGeocodeOsm(lat: number, lng: number) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
