import type { ITripPlanOutput } from "@/models/TripPlan";
import { getPeriodName, type TripDestinationInput } from "./validation";

const PERIOD_RANGES: Record<"morning" | "afternoon" | "evening" | "night", string> = {
  morning: "06:00 - 11:59",
  afternoon: "12:00 - 16:59",
  evening: "17:00 - 20:59",
  night: "21:00 - 05:59",
};

interface HourSample {
  hour: number;
  aqi: number;
  pm25: number;
  ozone: number;
}

interface HourlyForecastPayload {
  time?: string[];
  us_aqi?: number[];
  pm2_5?: number[];
  ozone?: number[];
}

function toHourSample(
  hour: number,
  idx: number,
  hourly: HourlyForecastPayload,
  place: TripDestinationInput
): HourSample {
  const rawAqi = hourly.us_aqi?.[idx];
  const rawPm25 = hourly.pm2_5?.[idx];
  const rawOzone = hourly.ozone?.[idx];
  return {
    hour,
    aqi: Math.round(rawAqi ?? place.usAqi ?? 100),
    pm25: Number((rawPm25 ?? place.pm25 ?? 35).toFixed(1)),
    ozone: Number((rawOzone ?? place.ozone ?? 30).toFixed(1)),
  };
}

function groupHourlyByDate(hourly: HourlyForecastPayload, place: TripDestinationInput) {
  const times = hourly.time ?? [];
  const byDate: Record<string, HourSample[]> = {};

  for (let i = 0; i < times.length; i++) {
    const [dStr, tStr] = times[i].split("T");
    if (!dStr || !tStr) continue;
    const hour = parseInt(tStr.slice(0, 2), 10);
    if (!byDate[dStr]) byDate[dStr] = [];
    byDate[dStr].push(toHourSample(hour, i, hourly, place));
  }
  return byDate;
}

function averageMetric(samples: HourSample[], pick: (s: HourSample) => number, decimals: number) {
  const avg = samples.reduce((sum, item) => sum + pick(item), 0) / samples.length;
  return decimals === 0 ? Math.round(avg) : Number(avg.toFixed(decimals));
}

function summarizePeriods(hours: HourSample[]) {
  const buckets: Record<"morning" | "afternoon" | "evening" | "night", HourSample[]> = {
    morning: [],
    afternoon: [],
    evening: [],
    night: [],
  };
  for (const h of hours) buckets[getPeriodName(h.hour)].push(h);

  return (["morning", "afternoon", "evening", "night"] as const)
    .filter((period) => buckets[period].length > 0)
    .map((period) => {
      const arr = buckets[period];
      return {
        period,
        time_range: PERIOD_RANGES[period],
        aqi: averageMetric(arr, (x) => x.aqi, 0),
        pm25: averageMetric(arr, (x) => x.pm25, 1),
        ozone: averageMetric(arr, (x) => x.ozone, 1),
      };
    });
}

function findCleanestWindow(hours: HourSample[]) {
  const daytime = hours.filter((h) => h.hour >= 6 && h.hour <= 20);
  let best = { start: "", end: "", avgAqi: 999, avgPm25: 999 };
  for (let i = 0; i < daytime.length - 1; i++) {
    const avgA = (daytime[i].aqi + daytime[i + 1].aqi) / 2;
    if (avgA >= best.avgAqi) continue;
    const avgP = (daytime[i].pm25 + daytime[i + 1].pm25) / 2;
    best = {
      start: `${String(daytime[i].hour).padStart(2, "0")}:00`,
      end: `${String(Math.min(23, daytime[i + 1].hour + 1)).padStart(2, "0")}:00`,
      avgAqi: Math.round(avgA),
      avgPm25: Number(avgP.toFixed(1)),
    };
  }
  return best.avgAqi < 999 ? best : null;
}

export async function fetchPlaceForecast(place: TripDestinationInput, dates: string[]) {
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.lat}&longitude=${place.lng}&hourly=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&timezone=auto&forecast_days=5`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { hourly?: HourlyForecastPayload };
    const byDate = groupHourlyByDate(data?.hourly ?? {}, place);

    return dates
      .filter((d) => Boolean(byDate[d]?.length))
      .map((date) => ({
        place: place.name,
        date,
        periods: summarizePeriods(byDate[date]),
        cleanest_window: findCleanestWindow(byDate[date]),
      }));
  } catch {
    return [];
  }
}

export function sanitizeTripJsonText(rawText: string): ITripPlanOutput {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  const parsed: unknown = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid trip plan JSON structure returned by AI.");
  }
  return parsed as ITripPlanOutput;
}
