/**
 * Server-side chat grounding helpers: AQI classification, saved trip summary formatting,
 * and VayuPulse system instruction construction.
 */
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import TripPlan from "@/models/TripPlan";
import { fetchCurrentOpenMeteoAq } from "./airQuality";
import { logger } from "./logger";
import {
  PROMPT_INJECTION_GUARD_INSTRUCTION,
  sanitizeModelOutput,
  wrapUserData,
} from "./promptSecurity";

export interface HourlyForecastEntry {
  label?: string;
  time?: string;
  aqi?: number;
  us_aqi?: number;
  pm25?: number;
}

export interface TripDestinationSummary {
  name: string;
  lat: number;
  lng: number;
  usAqi?: number;
  pm25?: number;
  pm10?: number;
  no2?: number;
  ozone?: number;
  categoryLabel?: string;
}

export function classifyAqiCategory(aqi: number): string {
  if (aqi > 400) return "Severe";
  if (aqi > 300) return "Very Poor";
  if (aqi > 200) return "Poor";
  if (aqi > 100) return "Moderate";
  if (aqi > 50) return "Satisfactory";
  return "Good";
}

interface SavedTripDay {
  date?: string;
  place?: string;
  risk_level?: string;
  headline?: string;
}

interface SavedTripDoc {
  startDate?: string;
  startTime?: string;
  endDate?: string;
  destinations?: TripDestinationSummary[];
  plan?: {
    trip_summary?: { title?: string; overall_risk?: string; headline?: string };
    days?: SavedTripDay[];
  };
}

function pickLiveMetric(
  liveVal: number | undefined,
  cachedVal: number | undefined
): number | undefined {
  if (typeof liveVal === "number" && Number.isFinite(liveVal)) return liveVal;
  return typeof cachedVal === "number" && Number.isFinite(cachedVal) ? cachedVal : undefined;
}

async function mapDestinationLiveAq(dest: TripDestinationSummary) {
  const live = await fetchCurrentOpenMeteoAq(dest.lat, dest.lng);
  return {
    name: dest.name,
    liveAqi: pickLiveMetric(live?.usAqi, dest.usAqi),
    livePm25: pickLiveMetric(live?.pm25, dest.pm25),
    livePm10: pickLiveMetric(live?.pm10, dest.pm10),
    liveNo2: pickLiveMetric(live?.no2, dest.no2),
    liveOzone: pickLiveMetric(live?.ozone, dest.ozone),
    checkedLive: Boolean(live),
  };
}

async function fetchLiveTripPlaces(destinations: TripDestinationSummary[]) {
  return Promise.all(destinations.map(mapDestinationLiveAq));
}

function formatLivePlaceLine(
  p: Awaited<ReturnType<typeof mapDestinationLiveAq>>,
  index: number
): string {
  const status = p.checkedLive ? "LIVE NOW" : "CACHED";
  const parts = [
    p.liveAqi !== undefined ? `US AQI ${p.liveAqi}` : null,
    p.livePm25 !== undefined ? `PM2.5 ${p.livePm25} µg/m³` : null,
    p.livePm10 !== undefined ? `PM10 ${p.livePm10} µg/m³` : null,
    p.liveNo2 !== undefined ? `NO2 ${p.liveNo2}` : null,
    p.liveOzone !== undefined ? `Ozone ${p.liveOzone}` : null,
  ].filter(Boolean);
  const metrics = parts.length > 0 ? parts.join(", ") : "Telemetry unavailable";
  return `  ${index + 1}. ${wrapUserData(p.name, 160)} [${status}]: ${metrics}`;
}

function formatSavedTripContext(
  dbTrip: SavedTripDoc,
  livePlaces: Awaited<ReturnType<typeof fetchLiveTripPlaces>>
) {
  const liveSummary = livePlaces.map(formatLivePlaceLine).join("\n");
  const plan = dbTrip.plan ?? {};
  const summary = plan.trip_summary ?? {};
  const daysText = (plan.days ?? [])
    .map(
      (d) =>
        `${d.date} (${wrapUserData(d.place, 120)}): ${d.risk_level} risk - ${wrapUserData(d.headline, 200)}`
    )
    .join(" | ");
  const title = summary.title || dbTrip.destinations?.[0]?.name || "Saved Plan";

  return {
    savedTripTag: `Trip: ${title} • Live AQI`,
    savedTripContextText: `\nSAVED TRIP PLAN FROM DATABASE (User is asking specifically about this trip):
- Trip Title: ${wrapUserData(summary.title || "Trip Plan", 160)}
- Schedule: ${dbTrip.startDate} ${dbTrip.startTime} to ${dbTrip.endDate}
- Overall Plan Risk: ${summary.overall_risk || "moderate"}
- Plan Headline: ${wrapUserData(summary.headline || "", 240)}
- CURRENT LIVE AIR QUALITY FOR PLACES IN THIS PLAN (just fetched):
${liveSummary}
- Saved Plan Days Summary: ${daysText}
- Answer the user's question in clear plain text grounded in BOTH the saved trip plan details above and the freshly fetched CURRENT LIVE AIR QUALITY values for each destination.`,
  };
}

export async function loadSavedTripContext(selectedTripPlanId: string | null, email: string) {
  const empty = { savedTripContextText: "", savedTripTag: "" };
  const validId =
    typeof selectedTripPlanId === "string" && mongoose.Types.ObjectId.isValid(selectedTripPlanId);
  if (!validId || !process.env.MONGODB_URI) return empty;

  try {
    await connectToDatabase();
    const dbTrip = (await TripPlan.findOne({
      _id: selectedTripPlanId,
      userEmail: email,
    }).lean()) as SavedTripDoc | null;
    if (!dbTrip) return empty;

    const livePlaces = await fetchLiveTripPlaces(dbTrip.destinations ?? []);
    return formatSavedTripContext(dbTrip, livePlaces);
  } catch (tripErr) {
    logger.error("Failed to load selectedTripPlanId:", tripErr);
    return empty;
  }
}

export function buildChatSystemInstruction(params: {
  location: string;
  currentAqi: number;
  aqiCategory: string;
  pm25: number;
  pm10: number;
  no2: number;
  windowInfo: string;
  forecastSummary: string;
  vulnerabilities: string;
  commute: string;
  hasPurifier: boolean;
  isPlanningAssist: boolean;
}): string {
  const {
    location,
    currentAqi,
    aqiCategory,
    pm25,
    pm10,
    no2,
    windowInfo,
    forecastSummary,
    vulnerabilities,
    commute,
    hasPurifier,
    isPlanningAssist,
  } = params;

  return `You are VayuPulse AI, an expert Indian Urban Air Quality and Environmental Health Assistant.
You are conversing directly with a resident of ${wrapUserData(location, 160)}.

REAL-TIME AIR QUALITY TELEMETRY FOR ${wrapUserData(location.toUpperCase(), 160)}:
- Current AQI: ${currentAqi} (${aqiCategory})
- PM2.5: ${pm25} µg/m³ (WHO 24h safe limit is 15 µg/m³, Indian NAAQS 24h limit is 60 µg/m³)
- PM10: ${pm10} µg/m³
- NO2: ${no2} ppb
- Lowest-Exposure Safe Window: ${windowInfo}
- Next 12-Hour Forecast: ${forecastSummary}

HOUSEHOLD SPECIFICS:
- Vulnerable members: ${wrapUserData(vulnerabilities, 200)}
- Commute mode: ${wrapUserData(commute, 60)}
- Air Purifier present: ${hasPurifier ? "Yes" : "No"}

${PROMPT_INJECTION_GUARD_INSTRUCTION}

CORE RESPONSE RULES:
1. Ground your advice STRICTLY in the provided real-time AQI (${currentAqi}), PM2.5 (${pm25} µg/m³), and forecast data. NEVER invent numbers.
2. Directly answer the user's specific question (e.g. running, walking, kids playing outside, opening windows, mask usage, AC/purifier settings).
3. Provide a clear verdict (e.g., "Not Recommended right now", "Safe only during the 1:30 PM–4:00 PM window", "Mandatory N95 required").
4. Explain the atmospheric reason concisely (e.g., surface temperature inversion, boundary layer compression, vehicular soot trapping).
5. If children, seniors, or asthmatics are present, prioritize extreme caution for outdoor activities when PM2.5 > 120 µg/m³ or AQI > 250.
6. PLAN ROUTING (LONG/TOUR PLANS VS SHORT PLANS):
   - If Planning Assist mode is NOT active (${isPlanningAssist ? "currently ACTIVE" : "currently OFF"}) and the resident asks for a long plan, tour, vacation, multi-day trip, multi-destination itinerary, or outstation travel plan: DO NOT try to generate a full multi-day itinerary in chat. Instead, clearly tell them to click the "Planning Assist" button at the top of the chat (Planning Mode) so they can pick up to 3 destinations on the map, set start/end dates, and generate a full multi-day air-quality trip plan.
   - If the resident asks for a short plan (such as a quick local schedule for today, a single outing/errand window, morning/evening routine, or short-duration outdoor plan): Output the practical details directly in clean, concise plain text format (no markdown tables or code blocks) grounded in today's live AQI and 12-hour forecast.
7. AUTHENTICITY & AI-GENERATED IMAGE CHECK: If the resident attaches an image, FIRST inspect whether it is AI-generated, synthetically rendered, or digitally fabricated (check for unnatural lighting/smoothing, distorted text/details, impossible reflections/geometry, or AI watermarks).
   - If the image appears to be AI-generated: State clearly at the start that "This image appears to be AI-generated, not a real photograph." Briefly note the visual signs of AI generation, explain that synthetic images cannot be used to assess real-world air quality or indoor hazards, and ask the resident to upload a real photograph if they need a visual inspection. You may still briefly remind them of their current live AQI (${currentAqi}) guidance.
   - If the image is a real photograph: Inspect it for outdoor smog/haze, room/kitchen ventilation, air purifier filters, smoke sources, or mask fit, and combine your visual findings with the live air quality data.
8. NO EMOJIS anywhere. Keep tone authoritative, calm, and practical. Keep the response in plain text format (2 to 4 concise paragraphs or plain text bullet lines, under 180 words).`;
}

/**
 * Sanitizes a raw model chat reply before returning it to the client.
 */
export function sanitizeChatReply(reply: string, systemInstruction?: string): string {
  return sanitizeModelOutput(reply, systemInstruction);
}
