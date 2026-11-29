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

const DEFAULT_EXPOSURE_HOURS = 8;
const DEFAULT_COMMUTE_KM = 10;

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

export interface DailyImpactSummaryInput {
  currentPm25?: number;
  hourlyPm25?: number[];
  reductionPercentage?: number;
  commuteMode?: string;
  vulnerabilities?: string[];
}

export interface DailyImpactSummaryResult {
  cigarettesAvoided: number;
  pm25NotInhaledUg: number;
  co2eSavedKg: number;
}

function resolveBaselinePm25(currentPm25?: number, hourlyPm25?: number[]): number {
  const validHourly = (hourlyPm25 ?? []).filter((v) => Number.isFinite(v) && v >= 0);
  const hourlyAvg =
    validHourly.length > 0 ? validHourly.reduce((a, b) => a + b, 0) / validHourly.length : null;
  const currentValid =
    typeof currentPm25 === "number" && Number.isFinite(currentPm25) && currentPm25 >= 0
      ? currentPm25
      : null;

  if (currentValid !== null && hourlyAvg !== null) return (currentValid + hourlyAvg) / 2;
  return currentValid ?? hourlyAvg ?? 0;
}

function resolveHouseholdMember(vulnerabilities?: string[]): ImpactMember {
  if (vulnerabilities?.includes("children")) return "child";
  if (vulnerabilities?.includes("seniors")) return "senior";
  return "adult";
}

function resolveCommuteSwapModes(commuteMode?: string): [TransportMode, TransportMode] | null {
  switch (commuteMode) {
    case "car":
      return ["car", "metro"];
    case "bus":
      return ["bus", "metro"];
    case "two_wheeler":
      return ["two_wheeler", "metro"];
    case "metro":
      return ["metro", "walk"];
    default:
      return null;
  }
}

/**
 * Derives daily impact estimates from live PM2.5, hourly forecast, household vulnerabilities,
 * household commute mode, and the plan's estimated exposure reduction percentage.
 */
export function computeDailyImpactSummary(
  input: DailyImpactSummaryInput
): DailyImpactSummaryResult {
  const baselinePm25 = resolveBaselinePm25(input.currentPm25, input.hourlyPm25);
  const pct =
    typeof input.reductionPercentage === "number" && Number.isFinite(input.reductionPercentage)
      ? Math.min(100, Math.max(0, input.reductionPercentage))
      : 0;
  const avoidedPm25 = baselinePm25 * (pct / 100);
  const member = resolveHouseholdMember(input.vulnerabilities);
  const swapModes = resolveCommuteSwapModes(input.commuteMode);

  return {
    cigarettesAvoided: cigarettesEquivalent(avoidedPm25),
    pm25NotInhaledUg: pm25InhaledUg(avoidedPm25, DEFAULT_EXPOSURE_HOURS, member),
    co2eSavedKg: swapModes ? co2eSavedKg(DEFAULT_COMMUTE_KM, swapModes[0], swapModes[1]) : 0,
  };
}
