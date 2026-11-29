/**
 * Pure, deterministic environmental and health-awareness math helpers.
 * Uses rule-of-thumb approximations without external APIs or LLM calls.
 */

export type ImpactMember = "child" | "adult" | "senior";

export type TransportMode = "car" | "two_wheeler" | "bus" | "metro" | "walk";

/** Berkeley Earth approximation: ~22 µg/m3 24-hour average PM2.5 ≈ 1 cigarette/day. */
export const PM25_PER_CIGARETTE_UG_M3 = 22;

/** Typical breathing rates (m3/h) by household member category. */
export const BREATHING_RATES_M3_PER_HOUR: Record<ImpactMember, number> = {
  child: 0.3,
  adult: 0.5,
  senior: 0.45,
};

/** Approximate tailpipe/operational CO2e emission factors in kg per passenger-km. */
export const TRANSPORT_EMISSION_FACTORS_KG_PER_KM: Record<TransportMode, number> = {
  car: 0.17,
  two_wheeler: 0.07,
  bus: 0.09,
  metro: 0.03,
  walk: 0,
};

/**
 * Conservative real-world residential portable HEPA purifier PM2.5 reduction fraction (50%).
 * Source: U.S. EPA, "Residential Air Cleaners: A Technical Summary" (EPA 402-F-09-002),
 * reflecting typical room air-changes-per-hour and envelope infiltration vs. outdoor air.
 */
export const PURIFIER_REMOVAL_FRACTION = 0.5;

/** Typical overnight sleep duration (hours) spent indoors with purifier running. */
export const NIGHT_EXPOSURE_HOURS = 8;

/** Representative daily round-trip commute distance (km) used for mode-shift CO2e estimates. */
export const DEFAULT_COMMUTE_KM = 10;

/** Representative daily outdoor activity window (hours) shifted to the cleanest forecast hours. */
export const OUTDOOR_SHIFT_HOURS = 2;

const DEFAULT_EXPOSURE_HOURS = 8;

function roundClean(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

function hasMode(mode: string): mode is TransportMode {
  return Object.prototype.hasOwnProperty.call(TRANSPORT_EMISSION_FACTORS_KG_PER_KM, mode);
}

/**
 * Converts a 24-hour average PM2.5 concentration (µg/m3) into equivalent cigarettes
 * using the Berkeley Earth rule of thumb (`pm25 / 22`).
 * Non-finite or non-positive inputs return `0`.
 */
export function cigarettesEquivalent(pm25_24h_avg: number): number {
  if (!Number.isFinite(pm25_24h_avg) || pm25_24h_avg <= 0) return 0;
  return roundClean(pm25_24h_avg / PM25_PER_CIGARETTE_UG_M3);
}

/**
 * Estimates inhaled PM2.5 mass (µg) over `hours` at ambient `pm25` (µg/m3) for a member tier.
 * Non-finite or non-positive `pm25` / `hours` return `0`; unknown members default to `"adult"`.
 */
export function pm25InhaledUg(pm25: number, hours: number, member: ImpactMember = "adult"): number {
  if (!Number.isFinite(pm25) || !Number.isFinite(hours) || pm25 <= 0 || hours <= 0) return 0;
  const rate = Object.prototype.hasOwnProperty.call(BREATHING_RATES_M3_PER_HOUR, member)
    ? BREATHING_RATES_M3_PER_HOUR[member]
    : BREATHING_RATES_M3_PER_HOUR.adult;
  return roundClean(pm25 * hours * rate);
}

/**
 * Computes CO2e saved (kg) over `km` when shifting from `fromMode` to `toMode`.
 * Non-finite/non-positive distances, unknown modes, or non-saving switches clamp to `0`.
 */
export function co2eSavedKg(km: number, fromMode: TransportMode, toMode: TransportMode): number {
  if (!Number.isFinite(km) || km <= 0 || !hasMode(fromMode) || !hasMode(toMode)) return 0;
  const diff =
    TRANSPORT_EMISSION_FACTORS_KG_PER_KM[fromMode] - TRANSPORT_EMISSION_FACTORS_KG_PER_KM[toMode];
  return diff > 0 ? roundClean(km * diff) : 0;
}

/**
 * Computes percentage exposure reduction from `before` to `after`, clamped to `[0, 100]`.
 * Non-finite inputs or `before <= 0` return `0`.
 */
export function reductionPct(before: number, after: number): number {
  if (!Number.isFinite(before) || !Number.isFinite(after) || before <= 0) return 0;
  const raw = ((before - after) / before) * 100;
  return roundClean(Math.min(100, Math.max(0, raw)));
}

export interface SafeWindowRange {
  available?: boolean;
  start?: string;
  end?: string;
}

export interface DailyImpactSummaryInput {
  hourlyPm25?: Array<number | undefined | null>;
  hourlyTimes?: Array<string | undefined>;
  safeOutdoorWindow?: SafeWindowRange | null;
  commuteMode?: string;
  vulnerabilities?: string[];
}

export interface DailyImpactSummaryResult {
  hasForecast: boolean;
  computedReductionPct: number;
  cigarettesAvoided: number;
  pm25NotInhaledUg: number;
  co2eSavedKg: number;
}

interface ForecastPoint {
  pm25: number;
  time?: string;
}

function collectValidForecastPoints(
  hourlyPm25?: Array<number | undefined | null>,
  hourlyTimes?: Array<string | undefined>
): ForecastPoint[] {
  if (!hourlyPm25 || hourlyPm25.length === 0) return [];
  const points: ForecastPoint[] = [];
  for (let i = 0; i < hourlyPm25.length; i++) {
    const val = hourlyPm25[i];
    if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
      points.push({ pm25: val, time: hourlyTimes?.[i] });
    }
  }
  return points;
}

function parseWindowClockHours(token?: string): number | null {
  if (!token) return null;
  const match = token.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) + Number(match[2]) / 60;
}

function parseForecastPointHour(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.match(/T(\d{2}):(\d{2})/);
  if (match) return Number(match[1]) + Number(match[2]) / 60;
  const parsed = new Date(timeStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getHours() + parsed.getMinutes() / 60;
}

function averageSafeWindowPm25(
  points: ForecastPoint[],
  safeWindow?: SafeWindowRange | null
): number | null {
  if (!safeWindow || safeWindow.available === false) return null;
  const startHr = parseWindowClockHours(safeWindow.start);
  const endHr = parseWindowClockHours(safeWindow.end);
  if (startHr === null || endHr === null || endHr <= startHr) return null;

  const inside = points.filter((p) => {
    const hr = parseForecastPointHour(p.time);
    return hr !== null && hr >= Math.floor(startHr) && hr <= endHr;
  });
  if (inside.length === 0) return null;
  return inside.reduce((acc, p) => acc + p.pm25, 0) / inside.length;
}

function lowestTwoHourWindowAvg(points: ForecastPoint[]): number {
  if (points.length === 1) return points[0].pm25;
  let minAvg = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length - 1; i++) {
    const avg = (points[i].pm25 + points[i + 1].pm25) / 2;
    if (avg < minAvg) minAvg = avg;
  }
  return minAvg;
}

export function resolveHouseholdMember(vulnerabilities?: string[]): ImpactMember {
  if (vulnerabilities?.includes("children")) return "child";
  if (vulnerabilities?.includes("seniors")) return "senior";
  return "adult";
}

export interface ForecastPm25Range {
  before: number;
  after: number;
}

/**
 * Computes baseline (`before`) mean forecast PM2.5 and cleanest-window (`after`) PM2.5
 * from `safe_outdoor_window` (or lowest contiguous 2-hour forecast window). Returns `null`
 * when no valid forecast points are provided.
 */
export function resolveForecastPm25Range(
  hourlyPm25?: Array<number | undefined | null>,
  hourlyTimes?: Array<string | undefined>,
  safeWindow?: SafeWindowRange | null
): ForecastPm25Range | null {
  const points = collectValidForecastPoints(hourlyPm25, hourlyTimes);
  if (points.length === 0) return null;
  const before = points.reduce((acc, p) => acc + p.pm25, 0) / points.length;
  const after = averageSafeWindowPm25(points, safeWindow) ?? lowestTwoHourWindowAvg(points);
  return { before, after };
}

/**
 * Derives daily impact estimates strictly from hourly forecast PM2.5, `safe_outdoor_window`
 * (falling back to the lowest 2-hour forecast window), `reductionPct(before, after)`,
 * and household vulnerabilities. Baseline `co2eSavedKg` remains `0` until a commute swap toggle is enabled.
 */
export function computeDailyImpactSummary(
  input: DailyImpactSummaryInput
): DailyImpactSummaryResult {
  const range = resolveForecastPm25Range(
    input.hourlyPm25,
    input.hourlyTimes,
    input.safeOutdoorWindow
  );
  if (!range) {
    return {
      hasForecast: false,
      computedReductionPct: 0,
      cigarettesAvoided: 0,
      pm25NotInhaledUg: 0,
      co2eSavedKg: 0,
    };
  }

  const pct = reductionPct(range.before, range.after);
  const avoidedPm25 = range.before * (pct / 100);
  const member = resolveHouseholdMember(input.vulnerabilities);

  return {
    hasForecast: true,
    computedReductionPct: roundClean(pct),
    cigarettesAvoided: cigarettesEquivalent(avoidedPm25),
    pm25NotInhaledUg: pm25InhaledUg(avoidedPm25, DEFAULT_EXPOSURE_HOURS, member),
    co2eSavedKg: 0,
  };
}

export interface WhatIfToggles {
  purifier: boolean;
  cleanWindow: boolean;
  metro: boolean;
}

function resolveMetroSwapSource(commuteMode?: string): TransportMode | null {
  if (commuteMode === "car" || commuteMode === "two_wheeler" || commuteMode === "bus") {
    return commuteMode;
  }
  return null;
}

function computeWindowDoseDelta(
  beforePm25: number,
  afterPm25: number,
  hours: number,
  member: ImpactMember
) {
  const pct = reductionPct(beforePm25, afterPm25);
  const avoidedConc = beforePm25 * (pct / 100);
  return {
    ug: pm25InhaledUg(avoidedConc, hours, member),
    cigs: cigarettesEquivalent(avoidedConc * (hours / 24)),
  };
}

/**
 * Recomputes daily impact totals from active What-If toggles (`purifier`, `cleanWindow`, `metro`)
 * without magic additive percentages. Baseline CO2e starts at `0` until `metro` is toggled on.
 */
export function computeWhatIfImpact(
  baseInput: DailyImpactSummaryInput,
  baseline: DailyImpactSummaryResult,
  toggles: WhatIfToggles
): DailyImpactSummaryResult {
  const range = resolveForecastPm25Range(
    baseInput.hourlyPm25,
    baseInput.hourlyTimes,
    baseInput.safeOutdoorWindow
  );
  if (!baseline.hasForecast || !range) return baseline;

  const member = resolveHouseholdMember(baseInput.vulnerabilities);
  const purifierDelta = toggles.purifier
    ? computeWindowDoseDelta(
        range.before,
        range.before * (1 - PURIFIER_REMOVAL_FRACTION),
        NIGHT_EXPOSURE_HOURS,
        member
      )
    : { ug: 0, cigs: 0 };
  const windowDelta = toggles.cleanWindow
    ? computeWindowDoseDelta(range.before, range.after, OUTDOOR_SHIFT_HOURS, member)
    : { ug: 0, cigs: 0 };
  const metroSource = toggles.metro ? resolveMetroSwapSource(baseInput.commuteMode) : null;
  const co2e = metroSource ? co2eSavedKg(DEFAULT_COMMUTE_KM, metroSource, "metro") : 0;

  return {
    ...baseline,
    cigarettesAvoided: baseline.cigarettesAvoided + purifierDelta.cigs + windowDelta.cigs,
    pm25NotInhaledUg: baseline.pm25NotInhaledUg + purifierDelta.ug + windowDelta.ug,
    co2eSavedKg: co2e,
  };
}
