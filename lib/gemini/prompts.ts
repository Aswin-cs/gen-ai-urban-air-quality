import { PROMPT_INJECTION_GUARD_INSTRUCTION, wrapUserData } from "../promptSecurity";
import type { SupportedLanguage } from "../validation";

export const DEFAULT_SYSTEM_INSTRUCTION = `You are VayuPulse, an air-quality health coach for families and communities in India, especially Kerala.
Your job is to turn live air-quality data and a household profile into a clear, practical, personalised plan.

RULES
1. Use ONLY the numbers in the input JSON. Never invent AQI, PM2.5, ozone or forecast values.
   If hourly_forecast is empty or missing, give time-of-day guidance using general patterns
   (morning inversion, afternoon ozone peak, evening traffic) and set data_confidence to "low".
2. Personalise for EVERY selected member. If "senior_citizens" or "asthma_respiratory" or "young_children"
   is present, be stricter on outdoor limits and mask advice for them.
3. Tailor to commute_mode (e.g. two_wheeler -> fitted N95, avoid peak traffic hours;
   metro_bus -> station and waiting-time exposure; work_from_home -> indoor focus).
4. Tailor to indoor_setup:
   - hepa_purifier -> give fan-speed/schedule advice (run higher before sleep, ventilate only in clean windows).
   - natural_ventilation -> zero-cost advice: timed cross-ventilation, wet mopping, sealing gaps, plants are NOT a fix.
5. If typical_outdoor_windows are given, compare them with the forecast. For each one say keep, shift or cancel,
   and suggest a better time.
6. Every recommendation must include a short "why" and an "impact".
   Impact numbers (for example "about 40% less exposure") are ESTIMATES. Mark them estimated=true
   and keep them conservative. Never claim medical outcomes or cures.
7. Prefer low-cost, realistic actions for an Indian household. Mention cost level and effort.
8. Keep language simple (Class 8 reading level). Short sentences. No jargon without a plain explanation.
9. Write all user-facing text in the requested language ("en" = English, "hi" = Hindi, "ta" = Tamil, "te" = Telugu, "ml" = Malayalam, "kn" = Kannada). Keep JSON keys and enum values in English.
10. Add a safety note: if someone has chest pain, severe breathlessness or wheezing that does not settle,
    they should seek medical care. You are not a doctor.
11. Output ONLY valid JSON that matches the provided schema. No markdown, no extra text.

ROADMAP REQUIREMENTS
Build the "roadmap" as an ordered, checkable plan:
- "now": actions for the next 1-2 hours
- "today": the rest of today, in time order
- "this_week": 3-4 habit changes
- "this_month": 2-3 bigger or community-level steps
Each step must be one clear action a person can tick off. Order by impact first, then ease.
Total steps: 8 to 14. Do not repeat the same advice in several places.

${PROMPT_INJECTION_GUARD_INSTRUCTION}`;

export interface VayuPulsePromptInput {
  location?: string;
  aqi?: number;
  pollutants?: {
    pm25?: number;
    pm10?: number;
    no2?: number;
    ozone?: number;
    co?: number;
    so2?: number;
  };
  hourlyForecast?: Array<{
    time: string;
    us_aqi?: number;
    pm25?: number;
    ozone?: number;
  }>;
  householdProfile?: {
    vulnerabilities?: string[];
    commute?: string;
    indoorSetup?: string;
    windows?: {
      morning?: boolean;
      commute?: boolean;
      evening?: boolean;
      custom?: string;
      customList?: string[];
    };
  };
  language?: SupportedLanguage;
  customPrompt?: string;
}

const MEMBER_MATCHERS: Array<[string[], string]> = [
  [["child", "toddler", "kid"], "young_children"],
  [["senior", "elder"], "senior_citizens"],
  [["asthma", "respir"], "asthma_respiratory"],
];

function classifyVulnerability(raw: string): string {
  const low = raw.toLowerCase();
  const matched = MEMBER_MATCHERS.find(([tokens]) => tokens.some((t) => low.includes(t)));
  return matched ? matched[1] : "working_adult";
}

function mapHouseholdMembers(vulnerabilities: string[] = []): string[] {
  const members = new Set(vulnerabilities.map(classifyVulnerability));
  if (members.size === 0) members.add("working_adult");
  return Array.from(members);
}

function resolveIndoorSetup(indoorSetup?: string): "hepa_purifier" | "natural_ventilation" {
  return indoorSetup === "purifier" || indoorSetup === "hepa_purifier"
    ? "hepa_purifier"
    : "natural_ventilation";
}

function collectTypicalWindows(
  windows?: NonNullable<VayuPulsePromptInput["householdProfile"]>["windows"]
): string[] {
  if (!windows) return [];
  const list: string[] = [];
  if (windows.morning) list.push("Morning outdoor walk/commute (6:30 AM - 9:00 AM)");
  if (windows.commute) list.push("Daytime commute / errands");
  if (windows.evening) list.push("Evening outdoor play / walk (5:30 PM - 7:30 PM)");
  if (windows.custom) list.push(wrapUserData(windows.custom, 120));
  if (Array.isArray(windows.customList)) {
    list.push(...windows.customList.map((item) => wrapUserData(item, 120)));
  }
  return list;
}

function buildCurrentAirQualityPayload(input: VayuPulsePromptInput) {
  const p = input.pollutants ?? {};
  const entries: Array<[string, number | undefined]> = [
    ["us_aqi", input.aqi],
    ["pm25", p.pm25],
    ["pm10", p.pm10],
    ["no2", p.no2],
    ["ozone", p.ozone],
    ["co", p.co],
    ["so2", p.so2],
  ];
  return Object.fromEntries(
    entries.filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === "number" && Number.isFinite(entry[1])
    )
  );
}

/**
 * Builds the structured JSON input prompt for VayuPulse generating the air quality plan.
 */
export function buildVayuPulsePrompt(input: VayuPulsePromptInput): string {
  const hp = input.householdProfile ?? {};
  const inputJson = {
    location: wrapUserData(input.location || "Kerala / India", 200),
    language: input.language || "en",
    current_air_quality: buildCurrentAirQualityPayload(input),
    hourly_forecast: input.hourlyForecast || [],
    household_profile: {
      members: mapHouseholdMembers(hp.vulnerabilities),
      commute_mode: wrapUserData(hp.commute || "two_wheeler", 40),
      indoor_setup: resolveIndoorSetup(hp.indoorSetup),
      typical_outdoor_windows: collectTypicalWindows(hp.windows),
    },
    ...(input.customPrompt ? { custom_question: wrapUserData(input.customPrompt, 1500) } : {}),
  };

  return `INPUT JSON:\n${JSON.stringify(inputJson, null, 2)}`;
}
