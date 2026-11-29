/**
 * CPCB National Air Quality Index (NAQI) piecewise linear breakpoint interpolation
 * for 24-hour PM2.5 and PM10 concentrations (µg/m³).
 */

interface NaqiBreakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

const MAX_NAQI_INDEX = 500;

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

function interpolateBreakpoints(
  concentration: number,
  breakpoints: ReadonlyArray<NaqiBreakpoint>
): number | null {
  if (!Number.isFinite(concentration) || concentration < 0) return null;
  const band = breakpoints.find((entry) => concentration <= entry.cHigh);
  if (!band) return MAX_NAQI_INDEX;
  const slope = (band.iHigh - band.iLow) / (band.cHigh - band.cLow);
  return Math.round(slope * (concentration - band.cLow) + band.iLow);
}

/**
 * Computes the CPCB NAQI sub-index (0–500) for a 24h PM2.5 concentration (µg/m³).
 * Returns `null` for negative or non-finite values.
 */
export function computePm25SubIndex(pm25: number): number | null {
  return interpolateBreakpoints(pm25, PM25_BREAKPOINTS);
}

/**
 * Computes the CPCB NAQI sub-index (0–500) for a 24h PM10 concentration (µg/m³).
 * Returns `null` for negative or non-finite values.
 */
export function computePm10SubIndex(pm10: number): number | null {
  return interpolateBreakpoints(pm10, PM10_BREAKPOINTS);
}

/**
 * Computes overall CPCB NAQI as the maximum sub-index across available PM2.5 and PM10 readings.
 * Returns `null` when neither PM2.5 nor PM10 is valid.
 */
export function computeCpcbNaqi(concentrations: { pm25?: number; pm10?: number }): number | null {
  const indices: number[] = [];
  if (concentrations.pm25 !== undefined) {
    const pm25Index = computePm25SubIndex(concentrations.pm25);
    if (pm25Index !== null) indices.push(pm25Index);
  }
  if (concentrations.pm10 !== undefined) {
    const pm10Index = computePm10SubIndex(concentrations.pm10);
    if (pm10Index !== null) indices.push(pm10Index);
  }
  return indices.length > 0 ? Math.max(...indices) : null;
}
