import { CPCB_MAX_STATION_DISTANCE_KM } from "./constants";
import { computeNaqiWithDetails, type NaqiPollutantKey } from "./naqi";

const CPCB_RESOURCE_ID = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69";
const CPCB_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface CpcbRawRecord {
  country?: string;
  state?: string;
  city?: string;
  station?: string;
  last_update?: string;
  latitude?: string | number;
  longitude?: string | number;
  pollutant_id?: string;
  min_value?: string | number;
  max_value?: string | number;
  avg_value?: string | number;
}

export interface CpcbStationReading {
  aqi: number;
  scale: "NAQI";
  dominantPollutant?: NaqiPollutantKey | null;
  isApproximation?: boolean;
  pm25?: number;
  pm10?: number;
  no2?: number;
  ozone?: number;
  co?: number;
  so2?: number;
  station: string;
  city: string;
  state: string;
  lastUpdate: string;
  distanceKm: number;
  source: "CPCB";
}

let cachedRecords: CpcbRawRecord[] | null = null;
let cachedAt = 0;
let inFlightCpcbFetch: Promise<CpcbRawRecord[]> | null = null;

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getCpcbRecords(): Promise<CpcbRawRecord[]> {
  const apiKey = process.env.DATA_GOV_API_KEY;
  if (!apiKey) return [];

  if (cachedRecords && Date.now() - cachedAt < CPCB_CACHE_TTL_MS) {
    return cachedRecords;
  }

  if (inFlightCpcbFetch) {
    return inFlightCpcbFetch;
  }

  inFlightCpcbFetch = (async () => {
    try {
      const url = `https://api.data.gov.in/resource/${CPCB_RESOURCE_ID}?api-key=${encodeURIComponent(
        apiKey
      )}&format=json&limit=10000`;
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return cachedRecords || [];
      const data = await res.json();
      const records = Array.isArray(data?.records) ? (data.records as CpcbRawRecord[]) : [];
      if (records.length > 0) {
        cachedRecords = records;
        cachedAt = Date.now();
      }
      return records;
    } catch {
      return cachedRecords || [];
    } finally {
      inFlightCpcbFetch = null;
    }
  })();

  return inFlightCpcbFetch;
}

interface GroupedStation {
  station: string;
  city: string;
  state: string;
  lastUpdate: string;
  lat: number;
  lng: number;
  distanceKm: number;
  subIndices: Record<string, number>;
}

function parseStationRow(
  rec: CpcbRawRecord,
  userLat: number,
  userLng: number
): {
  stationName: string;
  pid: string;
  avg: number;
  lat: number;
  lng: number;
  dist: number;
} | null {
  const sLat = Number(rec.latitude);
  const sLng = Number(rec.longitude);
  const avg = Number(rec.avg_value);
  const stationName = (rec.station || "").trim();
  const validNums =
    Number.isFinite(sLat) && Number.isFinite(sLng) && Number.isFinite(avg) && avg > 0;
  if (!stationName || !validNums) return null;

  const dist = haversineKm(userLat, userLng, sLat, sLng);
  if (dist > CPCB_MAX_STATION_DISTANCE_KM) return null;

  return {
    stationName,
    pid: (rec.pollutant_id || "").trim().toUpperCase(),
    avg,
    lat: sLat,
    lng: sLng,
    dist,
  };
}

function groupCpcbStations(records: CpcbRawRecord[], lat: number, lng: number): GroupedStation[] {
  const byStation = new Map<string, GroupedStation>();
  for (const rec of records) {
    const parsed = parseStationRow(rec, lat, lng);
    if (!parsed) continue;
    let entry = byStation.get(parsed.stationName);
    if (!entry) {
      entry = {
        station: parsed.stationName,
        city: (rec.city || "").trim(),
        state: (rec.state || "").trim(),
        lastUpdate: (rec.last_update || "").trim(),
        lat: parsed.lat,
        lng: parsed.lng,
        distanceKm: Number(parsed.dist.toFixed(1)),
        subIndices: {},
      };
      byStation.set(parsed.stationName, entry);
    }
    if (parsed.pid) entry.subIndices[parsed.pid] = parsed.avg;
  }
  return Array.from(byStation.values()).sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Finds the nearest CPCB CAAQMS station within 35 km of (lat, lng)
 * using data.gov.in resource 3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69.
 */
export async function fetchNearestCpcbAq(
  lat: number,
  lng: number
): Promise<CpcbStationReading | null> {
  const records = await getCpcbRecords();
  if (records.length === 0) return null;

  const candidates = groupCpcbStations(records, lat, lng);
  if (candidates.length === 0) return null;

  const best = candidates.find(
    (s) => s.subIndices["PM2.5"] != null || s.subIndices["PM10"] != null
  );
  if (!best) return null;

  const naqi = computeNaqiWithDetails({
    pm25: best.subIndices["PM2.5"],
    pm10: best.subIndices["PM10"],
    no2: best.subIndices["NO2"],
    so2: best.subIndices["SO2"],
    o3: best.subIndices["OZONE"],
    co: best.subIndices["CO"],
    isInstantaneous: true,
  });
  if (naqi.aqi === null) return null;

  return {
    aqi: naqi.aqi,
    scale: "NAQI",
    dominantPollutant: naqi.dominantPollutant,
    isApproximation: naqi.isApproximation,
    pm25: best.subIndices["PM2.5"],
    pm10: best.subIndices["PM10"],
    no2: best.subIndices["NO2"],
    ozone: best.subIndices["OZONE"],
    co: best.subIndices["CO"],
    so2: best.subIndices["SO2"],
    station: best.station,
    city: best.city,
    state: best.state,
    lastUpdate: best.lastUpdate,
    distanceKm: best.distanceKm,
    source: "CPCB",
  };
}

export function clearCpcbCacheForTests(): void {
  cachedRecords = null;
  cachedAt = 0;
  inFlightCpcbFetch = null;
}
