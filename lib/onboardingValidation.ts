import {
  sanitizeHouseholdProfile,
  sanitizeTextField,
  type SanitizedHouseholdProfile,
} from "./validation";
import { cleanStr, isPlainObject, readNum, validateAiPlanPayload } from "./aiPlanValidation";

export { validateAiPlanPayload };

export const MAX_ONBOARDING_BODY_BYTES = 200 * 1024;

export interface ValidatedAirQualityData {
  usAqi: number;
  scale?: "NAQI" | "US_AQI";
  pm25?: number;
  pm10?: number;
  no2?: number;
  ozone?: number;
  co?: number;
  so2?: number;
  category: string;
}

const OPTIONAL_POLLUTANT_RANGES: Array<
  [keyof Omit<ValidatedAirQualityData, "usAqi" | "scale" | "category">, number]
> = [
  ["pm25", 2000],
  ["pm10", 5000],
  ["no2", 2000],
  ["ozone", 2000],
  ["co", 100_000],
  ["so2", 2000],
];

function parseOptionalPollutants(
  input: Record<string, unknown>,
  target: ValidatedAirQualityData
): string | null {
  for (const [key, maxVal] of OPTIONAL_POLLUTANT_RANGES) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    const num = readNum(raw, 0, maxVal);
    if (num === null) return `airQualityData.${key} must be between 0 and ${maxVal}.`;
    target[key] = num;
  }
  return null;
}

function parseAirQualityCategory(
  rawCategory: unknown
): { ok: true; category: string } | { ok: false; error: string } {
  if (rawCategory === undefined || rawCategory === null) return { ok: true, category: "" };
  if (typeof rawCategory === "string") {
    const cleaned = cleanStr(rawCategory, 120);
    return cleaned !== null
      ? { ok: true, category: cleaned }
      : { ok: false, error: "airQualityData.category is too long." };
  }
  if (isPlainObject(rawCategory) && rawCategory.label !== undefined) {
    const label = cleanStr(rawCategory.label, 120);
    return label !== null
      ? { ok: true, category: label }
      : { ok: false, error: "airQualityData.category.label must be a string." };
  }
  return { ok: false, error: "airQualityData.category has an invalid format." };
}

export function validateAirQualityData(
  input: unknown
): { ok: true; data: ValidatedAirQualityData | undefined } | { ok: false; error: string } {
  if (input === undefined || input === null) return { ok: true, data: undefined };
  if (!isPlainObject(input)) return { ok: false, error: "airQualityData must be an object." };

  const usAqi = input.usAqi !== undefined ? readNum(input.usAqi, 0, 1000) : 100;
  if (usAqi === null) {
    return { ok: false, error: "airQualityData.usAqi must be a number between 0 and 1000." };
  }

  const scale = input.scale === "NAQI" || input.scale === "US_AQI" ? input.scale : undefined;
  const data: ValidatedAirQualityData = { usAqi, scale, category: "" };
  const pollutantError = parseOptionalPollutants(input, data);
  if (pollutantError) return { ok: false, error: pollutantError };

  const categoryCheck = parseAirQualityCategory(input.category);
  if (!categoryCheck.ok) return categoryCheck;
  data.category = categoryCheck.category;

  return { ok: true, data };
}

export interface ValidatedOnboardingPayload {
  locationName: string;
  lat: number;
  lng: number;
  householdProfile?: SanitizedHouseholdProfile;
  airQualityData?: ValidatedAirQualityData;
  aiPlan?: Record<string, unknown>;
  modelUsed: string;
}

export type OnboardingValidationResult =
  | { ok: true; data: ValidatedOnboardingPayload }
  | { ok: false; status: 400 | 413; code: "BAD_REQUEST" | "PAYLOAD_TOO_LARGE"; error: string };

function badRequest(error: string): OnboardingValidationResult {
  return { ok: false, status: 400, code: "BAD_REQUEST", error };
}

function parseOnboardingJson(
  rawBody: string
): { ok: true; body: Record<string, unknown> } | { ok: false; res: OnboardingValidationResult } {
  if (Buffer.byteLength(rawBody, "utf8") > MAX_ONBOARDING_BODY_BYTES) {
    return {
      ok: false,
      res: {
        ok: false,
        status: 413,
        code: "PAYLOAD_TOO_LARGE",
        error: "Request body exceeds the 200 KB maximum limit.",
      },
    };
  }
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!isPlainObject(parsed)) {
      return { ok: false, res: badRequest("Request body must be an object.") };
    }
    return { ok: true, body: parsed };
  } catch {
    return { ok: false, res: badRequest("Invalid JSON payload.") };
  }
}

function parseCoords(
  rawCoords: unknown
): { ok: true; lat: number; lng: number } | { ok: false; error: string } {
  if (rawCoords === undefined) return { ok: true, lat: 28.6139, lng: 77.209 };
  if (!isPlainObject(rawCoords)) return { ok: false, error: "coords must be an object." };
  const lat = readNum(rawCoords.lat, -90, 90);
  const lng = readNum(rawCoords.lng, -180, 180);
  if (lat === null || lng === null) {
    return {
      ok: false,
      error: "coords.lat (-90..90) and coords.lng (-180..180) must be valid numbers.",
    };
  }
  return { ok: true, lat, lng };
}

function isOptionalObject(val: unknown): boolean {
  return val === undefined || val === null || isPlainObject(val);
}

function isOptionalString(val: unknown): boolean {
  return val === undefined || val === null || typeof val === "string";
}

/**
 * Parses, size-caps (200 KB), strips unknown/server-controlled keys from,
 * and validates the `/api/user/onboarding` POST payload.
 */
export function validateOnboardingPayload(rawBody: string): OnboardingValidationResult {
  const jsonCheck = parseOnboardingJson(rawBody);
  if (!jsonCheck.ok) return jsonCheck.res;
  const parsed = jsonCheck.body;

  if (parsed.locationQuery !== undefined && typeof parsed.locationQuery !== "string") {
    return badRequest("locationQuery must be a string.");
  }
  if (!isOptionalObject(parsed.householdProfile)) {
    return badRequest("householdProfile must be an object.");
  }
  if (!isOptionalString(parsed.modelUsed)) return badRequest("modelUsed must be a string.");

  const coordsCheck = parseCoords(parsed.coords);
  if (!coordsCheck.ok) return badRequest(coordsCheck.error);

  const aqCheck = validateAirQualityData(parsed.airQualityData);
  if (!aqCheck.ok) return badRequest(aqCheck.error);

  let aiPlan: Record<string, unknown> | undefined;
  if (parsed.aiPlan !== undefined && parsed.aiPlan !== null) {
    const planCheck = validateAiPlanPayload(parsed.aiPlan);
    if (!planCheck.ok) return badRequest(planCheck.error);
    aiPlan = planCheck.plan;
  }

  return {
    ok: true,
    data: {
      locationName: sanitizeTextField(parsed.locationQuery, 160, "Custom Location"),
      lat: coordsCheck.lat,
      lng: coordsCheck.lng,
      householdProfile: sanitizeHouseholdProfile(parsed.householdProfile),
      airQualityData: aqCheck.data,
      aiPlan,
      modelUsed: sanitizeTextField(parsed.modelUsed, 80, "gemini"),
    },
  };
}
