/**
 * CPCB National Air Quality Index (NAQI) piecewise linear breakpoint interpolation.
 *
 * Official Source:
 * Central Pollution Control Board (CPCB), "National Air Quality Index",
 * Control of Urban Pollution Series CUPS/82/2014-15, Table 2.2 (Breakpoints for AQI Scale 0-500).
 *
 * Averaging periods per CPCB Table 2.2:
 * - PM2.5, PM10, NO2, SO2: 24-hour average (µg/m³)
 * - O3, CO: 8-hour average (O3 in µg/m³, CO in mg/m³)
 *
 * Note on Severe (401-500) upper bounds:
 * CPCB Table 2.2 specifies open-ended thresholds ("400+", "748+", "34+", "1600+") for NO2, O3,
 * CO, and SO2 without a published cHigh for index 500. To avoid inventing unverified breakpoints,
 * concentrations above those 301-400 upper bounds return 401 (Severe category entry).
 */

interface NaqiBreakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

export type NaqiPollutantKey = "pm25" | "pm10" | "no2" | "so2" | "o3" | "co";

export interface NaqiConcentrations {
  pm25?: number;
  pm10?: number;
  no2?: number;
  so2?: number;
  o3?: number;
  co?: number;
  /** True when inputs are instantaneous/hourly readings rather than official 8h/24h averages. */
  isInstantaneous?: boolean;
}

export interface NaqiResult {
  aqi: number | null;
  dominantPollutant: NaqiPollutantKey | null;
  subIndices: Partial<Record<NaqiPollutantKey, number>>;
  meetsMinimumCriteria: boolean;
  isApproximation: boolean;
}

const MAX_NAQI_INDEX = 500;
const SEVERE_ENTRY_INDEX = 401;

const PM25_BREAKPOINTS: ReadonlyArray<NaqiBreakpoint> = [
  { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
  { cLow: 30, cHigh: 60, iLow: 50, iHigh: 100 },
  { cLow: 60, cHigh: 90, iLow: 100, iHigh: 200 },
  { cLow: 90, cHigh: 120, iLow: 200, iHigh: 300 },
  { cLow: 120, cHigh: 250, iLow: 300, iHigh: 400 },
  { cLow: 250, cHigh: 380, iLow: 400, iHigh: 500 },
];

const PM10_BREAKPOINTS: ReadonlyArray<NaqiBreakpoint> = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 50, cHigh: 100, iLow: 50, iHigh: 100 },
  { cLow: 100, cHigh: 250, iLow: 100, iHigh: 200 },
  { cLow: 250, cHigh: 350, iLow: 200, iHigh: 300 },
  { cLow: 350, cHigh: 430, iLow: 300, iHigh: 400 },
  { cLow: 430, cHigh: 510, iLow: 400, iHigh: 500 },
];

const NO2_BREAKPOINTS: ReadonlyArray<NaqiBreakpoint> = [
  { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
  { cLow: 40, cHigh: 80, iLow: 50, iHigh: 100 },
  { cLow: 80, cHigh: 180, iLow: 100, iHigh: 200 },
  { cLow: 180, cHigh: 280, iLow: 200, iHigh: 300 },
  { cLow: 280, cHigh: 400, iLow: 300, iHigh: 400 },
];

const SO2_BREAKPOINTS: ReadonlyArray<NaqiBreakpoint> = [
  { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
  { cLow: 40, cHigh: 80, iLow: 50, iHigh: 100 },
  { cLow: 80, cHigh: 380, iLow: 100, iHigh: 200 },
  { cLow: 380, cHigh: 800, iLow: 200, iHigh: 300 },
  { cLow: 800, cHigh: 1600, iLow: 300, iHigh: 400 },
];

const O3_BREAKPOINTS: ReadonlyArray<NaqiBreakpoint> = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 50, cHigh: 100, iLow: 50, iHigh: 100 },
  { cLow: 100, cHigh: 168, iLow: 100, iHigh: 200 },
  { cLow: 168, cHigh: 208, iLow: 200, iHigh: 300 },
  { cLow: 208, cHigh: 748, iLow: 300, iHigh: 400 },
];

const CO_BREAKPOINTS: ReadonlyArray<NaqiBreakpoint> = [
  { cLow: 0, cHigh: 1.0, iLow: 0, iHigh: 50 },
  { cLow: 1.0, cHigh: 2.0, iLow: 50, iHigh: 100 },
  { cLow: 2.0, cHigh: 10, iLow: 100, iHigh: 200 },
  { cLow: 10, cHigh: 17, iLow: 200, iHigh: 300 },
  { cLow: 17, cHigh: 34, iLow: 300, iHigh: 400 },
];

function interpolateBreakpoints(
  concentration: number,
  breakpoints: ReadonlyArray<NaqiBreakpoint>,
  overflowIndex: number
): number | null {
  if (!Number.isFinite(concentration) || concentration < 0) return null;
  const band = breakpoints.find((entry) => concentration <= entry.cHigh);
  if (!band) return overflowIndex;
  const slope = (band.iHigh - band.iLow) / (band.cHigh - band.cLow);
  return Math.round(slope * (concentration - band.cLow) + band.iLow);
}

/** 24-hour PM2.5 (µg/m³) sub-index (0-500). */
export function computePm25SubIndex(pm25: number): number | null {
  return interpolateBreakpoints(pm25, PM25_BREAKPOINTS, MAX_NAQI_INDEX);
}

/** 24-hour PM10 (µg/m³) sub-index (0-500). */
export function computePm10SubIndex(pm10: number): number | null {
  return interpolateBreakpoints(pm10, PM10_BREAKPOINTS, MAX_NAQI_INDEX);
}

/** 24-hour NO2 (µg/m³) sub-index (0-401). */
export function computeNo2SubIndex(no2: number): number | null {
  return interpolateBreakpoints(no2, NO2_BREAKPOINTS, SEVERE_ENTRY_INDEX);
}

/** 24-hour SO2 (µg/m³) sub-index (0-401). */
export function computeSo2SubIndex(so2: number): number | null {
  return interpolateBreakpoints(so2, SO2_BREAKPOINTS, SEVERE_ENTRY_INDEX);
}

/** 8-hour O3 (µg/m³) sub-index (0-401). */
export function computeO3SubIndex(o3: number): number | null {
  return interpolateBreakpoints(o3, O3_BREAKPOINTS, SEVERE_ENTRY_INDEX);
}

/** 8-hour CO (mg/m³) sub-index (0-401). */
export function computeCoSubIndex(coMgM3: number): number | null {
  return interpolateBreakpoints(coMgM3, CO_BREAKPOINTS, SEVERE_ENTRY_INDEX);
}

const SUB_INDEX_COMPUTERS: ReadonlyArray<{
  key: NaqiPollutantKey;
  fn: (val: number) => number | null;
}> = [
  { key: "pm25", fn: computePm25SubIndex },
  { key: "pm10", fn: computePm10SubIndex },
  { key: "no2", fn: computeNo2SubIndex },
  { key: "so2", fn: computeSo2SubIndex },
  { key: "o3", fn: computeO3SubIndex },
  { key: "co", fn: computeCoSubIndex },
];

/**
 * Computes overall CPCB NAQI and dominant pollutant following CPCB's official minimum data rule:
 * at least 3 pollutants must be valid, and at least one must be PM2.5 or PM10.
 */
export function computeNaqiWithDetails(concentrations: NaqiConcentrations): NaqiResult {
  const subIndices: Partial<Record<NaqiPollutantKey, number>> = {};
  let validCount = 0;

  for (const { key, fn } of SUB_INDEX_COMPUTERS) {
    const val = concentrations[key];
    if (val === undefined) continue;
    const idx = fn(val);
    if (idx !== null) {
      subIndices[key] = idx;
      validCount += 1;
    }
  }

  const hasParticulate = subIndices.pm25 !== undefined || subIndices.pm10 !== undefined;
  const meetsMinimumCriteria = validCount >= 3 && hasParticulate;
  if (!meetsMinimumCriteria) {
    return {
      aqi: null,
      dominantPollutant: null,
      subIndices,
      meetsMinimumCriteria: false,
      isApproximation: Boolean(concentrations.isInstantaneous),
    };
  }

  let dominantPollutant: NaqiPollutantKey | null = null;
  let maxAqi = -1;
  for (const { key } of SUB_INDEX_COMPUTERS) {
    const idx = subIndices[key];
    if (idx !== undefined && idx > maxAqi) {
      maxAqi = idx;
      dominantPollutant = key;
    }
  }

  return {
    aqi: maxAqi,
    dominantPollutant,
    subIndices,
    meetsMinimumCriteria: true,
    isApproximation: Boolean(concentrations.isInstantaneous),
  };
}

/**
 * Computes overall CPCB NAQI (0-500) following CPCB's 3-pollutant + particulate rule.
 * Returns `null` when fewer than 3 valid pollutants or neither PM2.5 nor PM10 is present.
 */
export function computeCpcbNaqi(concentrations: NaqiConcentrations): number | null {
  return computeNaqiWithDetails(concentrations).aqi;
}
