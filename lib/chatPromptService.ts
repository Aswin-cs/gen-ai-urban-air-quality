/**
 * Validates chat API request payloads, builds grounded prompt context from live AQI,
 * 12-hour forecast, household profile, and optional trip itineraries, and strips unsafe inputs.
 */
import { errorResponse } from "./apiAuth";
import { MAX_UPLOAD_BASE64_LENGTH } from "./constants";
import {
  buildChatSystemInstruction,
  classifyAqiCategory,
  loadSavedTripContext,
  type HourlyForecastEntry,
  type TripDestinationSummary,
} from "./chatService";
import { wrapUserData } from "./promptSecurity";
import {
  MAX_CHAT_MESSAGE_LENGTH,
  isAllowedImageMime,
  sanitizeChatHistory,
  sanitizeTextField,
  validateChatHistoryInput,
} from "./validation";

export interface ChatRequestPayload {
  message?: string;
  image?: { data?: string; mimeType?: string };
  mode?: string;
  hourlyForecast?: HourlyForecastEntry[];
  tripPlan?: {
    destinations?: TripDestinationSummary[];
    startDate?: string;
    startTime?: string;
    endDate?: string;
  } | null;
  selectedTripPlanId?: string | null;
  history?: unknown;
  location?: string;
  aqi?: number;
  pollutants?: { pm25?: number; pm10?: number; no2?: number };
  householdProfile?: {
    vulnerabilities?: string[];
    commute?: string;
    indoorSetup?: string;
  };
  safeOutdoorWindow?: {
    startTime?: string;
    endTime?: string;
    lowestEstimatedPm25?: number;
    reasoning?: string;
  } | null;
}

function validateAttachedImage(image: ChatRequestPayload["image"]) {
  if (!image?.data) return null;
  if (image.data.length > MAX_UPLOAD_BASE64_LENGTH) {
    return errorResponse(
      "BAD_REQUEST",
      "Uploaded image exceeds the 5 MB maximum file size limit.",
      400
    );
  }
  if (!isAllowedImageMime(image.mimeType)) {
    return errorResponse(
      "BAD_REQUEST",
      "Unsupported image format. Please upload JPG, PNG, WebP, or GIF.",
      400
    );
  }
  return null;
}

function validateMessagePresenceAndLength(
  body: ChatRequestPayload,
  hasImage: boolean,
  hasTripPlan: boolean
) {
  const msg = typeof body.message === "string" ? body.message.trim() : "";
  if (!msg && !hasImage && !hasTripPlan) {
    return {
      ok: false as const,
      error: errorResponse("BAD_REQUEST", "A message or an image is required.", 400),
    };
  }
  if (typeof body.message === "string" && body.message.length > MAX_CHAT_MESSAGE_LENGTH) {
    return {
      ok: false as const,
      error: errorResponse(
        "BAD_REQUEST",
        `Message must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer.`,
        400
      ),
    };
  }
  return { ok: true as const, msg };
}

export function validateChatRequestBody(body: ChatRequestPayload) {
  const hasImage = Boolean(body.image && body.image.data && body.image.data.length > 0);
  const hasTripPlan = Boolean(
    body.tripPlan && body.tripPlan.destinations && body.tripPlan.destinations.length > 0
  );
  const msgCheck = validateMessagePresenceAndLength(body, hasImage, hasTripPlan);
  if (!msgCheck.ok) return msgCheck;

  const historyCheck = validateChatHistoryInput(body.history);
  if (!historyCheck.ok) {
    return { ok: false as const, error: errorResponse("BAD_REQUEST", historyCheck.error, 400) };
  }

  const imageError = hasImage ? validateAttachedImage(body.image) : null;
  if (imageError) return { ok: false as const, error: imageError };

  return {
    ok: true as const,
    hasImage,
    hasTripPlan,
    queryText: resolveQueryText(msgCheck.msg, hasTripPlan, body.mode),
  };
}

function resolveQueryText(trimmedMsg: string, hasTripPlan: boolean, mode?: string): string {
  if (trimmedMsg) return trimmedMsg;
  if (hasTripPlan) {
    return "Create an outdoor & trip air-quality protection plan for my selected destinations, start time, and end date.";
  }
  if (mode === "planning_assist") {
    return "Help me plan my day's outdoor activities, commute, and indoor ventilation around today's air quality.";
  }
  return "Analyze this image for air quality, smoke, dust, ventilation, or indoor pollution risks based on my location's air quality.";
}

function formatForecastSummary(hourlyForecast?: HourlyForecastEntry[]): string {
  if (!Array.isArray(hourlyForecast) || hourlyForecast.length === 0) return "Not provided";
  return hourlyForecast
    .slice(0, 12)
    .map((h) => `${h.label || h.time}: AQI ${h.aqi ?? h.us_aqi ?? "--"} (PM2.5 ${h.pm25 ?? "--"})`)
    .join(", ");
}

function buildPlanningInstruction(
  isPlanningAssist: boolean,
  tripPlan: ChatRequestPayload["tripPlan"],
  forecastSummary: string
): string {
  if (!isPlanningAssist) return "";
  if (tripPlan?.destinations?.length) {
    const destLines = tripPlan.destinations
      .map(
        (d, idx) =>
          `${idx + 1}. ${wrapUserData(d.name, 160)}: US AQI ${d.usAqi ?? "--"} (${d.categoryLabel || "Live"}), PM2.5 ${d.pm25 ?? "--"} µg/m³, PM10 ${d.pm10 ?? "--"} µg/m³, NO2 ${d.no2 ?? "--"} µg/m³, Ozone ${d.ozone ?? "--"} µg/m³`
      )
      .join("\n  ");
    return `\nTRIP & OUTDOOR PLANNING ASSIST MODE ACTIVE:
- Trip Schedule: Starts on ${tripPlan.startDate || "today"} at ${tripPlan.startTime || "now"}, End Date: ${tripPlan.endDate || "today"}
- Selected Destinations (Live Open-Meteo Air Quality):
  ${destLines}
- Home Baseline 12-Hour Forecast: ${forecastSummary}
- Create a practical, structured Trip & Outdoor Air Protection Plan:
  1) Destination Air Quality Comparison (highlight cleanest vs highest-risk stop using exact AQI & PM2.5)
  2) Recommended Timing & Route Order (from ${tripPlan.startDate || "today"} ${tripPlan.startTime || "now"} through ${tripPlan.endDate || "today"})
  3) Protective Gear & Travel Checklist (N95 masks, vehicle AC recirculation, hydration, sensitive-group precautions)`;
  }
  return `\nPLANNING ASSIST MODE ACTIVE:
- 12-Hour Hourly Forecast: ${forecastSummary}
- Create a clear, time-blocked action plan tailored to the user's schedule and the hourly forecast above:
  1) Best Time Slots (exact hours with lowest AQI/PM2.5)
  2) Activities to Shift or Avoid (peak pollution hours)
  3) Quick Preparation Checklist (masks, ventilation/purifier timings)
- Keep it concise, structured with clean bullet points, and grounded strictly in the provided forecast numbers.`;
}

function describeSafeWindow(win: ChatRequestPayload["safeOutdoorWindow"]): string {
  if (!win) {
    return "Afternoon window (approx. 1:30 PM to 4:00 PM when solar heating disperses nocturnal inversion)";
  }
  const pmNote = win.lowestEstimatedPm25 ?? "moderately lower";
  const reasonNote = wrapUserData(win.reasoning || "Solar heating boundary layer mixing", 200);
  return `${win.startTime} to ${win.endTime} (Estimated lowest PM2.5: ${pmNote} µg/m³; Reason: ${reasonNote})`;
}

function resolveChatInstructionFields(
  body: ChatRequestPayload,
  location: string,
  currentAqi: number,
  aqiCategory: string
) {
  const pollutants = body.pollutants ?? {};
  const hp = body.householdProfile ?? {};
  const isPlanningAssist = body.mode === "planning_assist";
  const forecastSummary = formatForecastSummary(body.hourlyForecast);
  return {
    isPlanningAssist,
    forecastSummary,
    systemInstruction: buildChatSystemInstruction({
      location,
      currentAqi,
      aqiCategory,
      pm25: pollutants.pm25 ?? 145,
      pm10: pollutants.pm10 ?? 240,
      no2: pollutants.no2 ?? 42,
      windowInfo: describeSafeWindow(body.safeOutdoorWindow),
      forecastSummary,
      vulnerabilities: hp.vulnerabilities?.length
        ? hp.vulnerabilities.join(", ")
        : "General demographic (no reported respiratory vulnerabilities)",
      commute: hp.commute || "standard transit",
      hasPurifier: hp.indoorSetup === "purifier",
      isPlanningAssist,
    }),
  };
}

export async function buildChatExecutionContext(params: {
  body: ChatRequestPayload;
  email: string;
  hasImage: boolean;
  queryText: string;
}) {
  const { body, email, hasImage, queryText } = params;
  const location = sanitizeTextField(body.location ?? "Delhi NCR, India", 160, "Delhi NCR, India");
  const currentAqi = Number(body.aqi) || 280;
  const aqiCategory = classifyAqiCategory(currentAqi);
  const { isPlanningAssist, forecastSummary, systemInstruction } = resolveChatInstructionFields(
    body,
    location,
    currentAqi,
    aqiCategory
  );

  const { savedTripContextText, savedTripTag } = await loadSavedTripContext(
    body.selectedTripPlanId ?? null,
    email
  );
  const imageNote = hasImage
    ? "\n[An image has been attached by the resident. First verify whether it is AI-generated or a real photograph; if AI-generated, clearly report that it is AI-generated before anything else. Otherwise, perform visual air-quality/environment inspection.]"
    : "";
  const planningInstruction = buildPlanningInstruction(
    isPlanningAssist,
    body.tripPlan,
    forecastSummary
  );
  const safeHistory = sanitizeChatHistory(body.history);
  const wrappedHistory = safeHistory ? `${wrapUserData(safeHistory, 2500)}\n` : "";
  const wrappedQuery = wrapUserData(queryText, MAX_CHAT_MESSAGE_LENGTH);
  const prompt = `${wrappedHistory}RESIDENT QUERY: ${wrappedQuery}${imageNote}${planningInstruction}${savedTripContextText}\n\nProvide a direct, scientifically grounded, actionable answer based on the ambient air quality in ${wrapUserData(location, 160)}:`;

  return {
    location,
    currentAqi,
    aqiCategory,
    isPlanningAssist,
    savedTripTag,
    systemInstruction,
    prompt,
  };
}

export function detectLongPlanIntent(params: {
  isPlanningAssist: boolean;
  hasTripPlan: boolean;
  selectedTripPlanId?: string | null;
  queryText: string;
  reply: string;
}): boolean {
  if (params.isPlanningAssist || params.hasTripPlan || params.selectedTripPlanId) return false;
  return (
    /\b(tour|trip|vacation|holiday|itinerary|multi[- ]?day|road ?trip|travel plan|long plan|outstation|weekend getaway|next week)\b/i.test(
      params.queryText
    ) ||
    /\b\d+\s*[- ]?days?\s+(plan|trip|tour|visit|travel)\b/i.test(params.queryText) ||
    /planning assist/i.test(params.reply)
  );
}
