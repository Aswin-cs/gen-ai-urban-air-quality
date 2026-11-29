import { getHeroRiskMeta } from "./airQuality";
import type { AqiScale } from "./airQualityConstants";
import { MEMBER_GUIDANCE_TABLE, RISK_META, type MemberKey } from "./fallbackPlanTables";
import {
  cigarettesEquivalent,
  co2eSavedKg,
  computeDailyImpactSummary,
  type TransportMode,
} from "./impactMath";
import type { AirPlan, HouseholdProfileState, MainConcern, RiskLevel } from "@/types/airPlan";

export interface FallbackPlanInput {
  location?: string;
  aqi?: number;
  scale?: AqiScale;
  pollutants?: { pm25?: number; pm10?: number; no2?: number; ozone?: number };
  hourlyForecast?: Array<{ time: string; us_aqi?: number; pm25?: number; ozone?: number }>;
  householdProfile?: HouseholdProfileState;
}

function resolveMainConcern(pollutants?: FallbackPlanInput["pollutants"]): MainConcern {
  if (!pollutants) return "pm25";
  if ((pollutants.pm25 ?? 0) >= 35) return "pm25";
  if ((pollutants.pm10 ?? 0) >= 100) return "pm10";
  if ((pollutants.no2 ?? 0) >= 80) return "no2";
  if ((pollutants.ozone ?? 0) >= 100) return "ozone";
  return "pm25";
}

function formatHourShort(isoTime: string): string {
  const match = isoTime.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : "13:30";
}

function pointScore(pt: { pm25?: number; us_aqi?: number }, fallbackPm25: number): number {
  return pt.pm25 ?? pt.us_aqi ?? fallbackPm25;
}

export function selectSafeOutdoorWindow(
  hourlyForecast: FallbackPlanInput["hourlyForecast"],
  fallbackPm25: number,
  riskLevel: RiskLevel
) {
  const valid = (hourlyForecast ?? []).filter(
    (h) => typeof h.time === "string" && Number.isFinite(h.pm25 ?? h.us_aqi)
  );
  if (valid.length === 0) {
    return {
      available: riskLevel !== "severe",
      start: "13:30",
      end: "15:30",
      reason: "Afternoon mixing typically lowers ground-level particulates.",
      expected_pm25: Math.round(fallbackPm25 * 10) / 10,
      best_for: riskLevel === "severe" ? ["Essential transit only"] : ["Short errands", "Transit"],
    };
  }

  let bestIdx = 0;
  let bestScore = Infinity;
  const span = valid.length >= 2 ? 2 : 1;
  for (let i = 0; i <= valid.length - span; i++) {
    const first = pointScore(valid[i], fallbackPm25);
    const score = span === 2 ? (first + pointScore(valid[i + 1], fallbackPm25)) / 2 : first;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  const endIdx = Math.min(bestIdx + span - 1, valid.length - 1);
  const expectedPm25 = Math.round((valid[bestIdx].pm25 ?? fallbackPm25) * 10) / 10;
  const available = riskLevel !== "severe" && expectedPm25 <= 120;
  return {
    available,
    start: formatHourShort(valid[bestIdx].time),
    end: formatHourShort(valid[endIdx].time),
    reason: available
      ? `Lowest forecasted PM2.5 (${expectedPm25} µg/m³) in the upcoming 12-hour window.`
      : "Forecasted PM2.5 remains elevated across all hours; minimize outdoor time.",
    expected_pm25: expectedPm25,
    best_for: available ? ["Short errands", "Light walk"] : ["Essential transit only"],
  };
}

function resolveMemberKeys(vulnerabilities?: string[]): MemberKey[] {
  const keys = new Set<MemberKey>(["working_adult"]);
  const map: Record<string, MemberKey> = {
    young_children: "young_children",
    children: "young_children",
    senior_citizens: "senior_citizens",
    seniors: "senior_citizens",
    asthma: "asthma_respiratory",
    asthma_respiratory: "asthma_respiratory",
    heart_lung: "asthma_respiratory",
  };
  for (const v of vulnerabilities ?? []) {
    const mapped = map[v.toLowerCase()];
    if (mapped) keys.add(mapped);
  }
  return Array.from(keys);
}

function resolveCommuteMode(raw?: string): TransportMode {
  if (raw === "car" || raw === "two_wheeler" || raw === "bus" || raw === "metro") return raw;
  return "two_wheeler";
}

function buildDailyRoutineSection(opts: {
  risk: RiskLevel;
  safeWindow: ReturnType<typeof selectSafeOutdoorWindow>;
  setup: "hepa_purifier" | "natural_ventilation";
  reductionPct: number;
  cigsSaved: number;
}): NonNullable<AirPlan["daily_routine"]> {
  const { risk, safeWindow, setup, reductionPct, cigsSaved } = opts;
  return [
    {
      period: "morning",
      time_range: "07:00 - 10:00",
      risk_level: risk,
      instead_of: "Unprotected morning rush-hour commute",
      do_this: "Use N95 protection and avoid idling traffic corridors",
      why_it_matters: "Morning inversion traps particulates near street level.",
      impact: { badge: `-${reductionPct}% est. dose`, estimated: true },
    },
    {
      period: "afternoon",
      time_range: `${safeWindow.start} - ${safeWindow.end}`,
      risk_level: risk === "severe" ? "high" : "moderate",
      instead_of: "Random afternoon errands",
      do_this: "Schedule essential outdoor errands in this cleaner window",
      why_it_matters: "Solar mixing lowers ground-level PM2.5.",
      impact: { badge: `${safeWindow.expected_pm25} µg/m³ window`, estimated: true },
    },
    {
      period: "night",
      time_range: "21:00 - 06:00",
      risk_level: risk,
      instead_of: "Sleeping with dusty cross-ventilation",
      do_this:
        setup === "hepa_purifier"
          ? "Run HEPA purifier on sleep mode with windows shut"
          : "Seal bedroom gaps and damp-mop before sleep",
      why_it_matters: "Reduces overnight inhaled PM2.5 dose by ~8 hours.",
      impact: { badge: `-${cigsSaved.toFixed(1)} cig eq.`, estimated: true },
    },
  ];
}

function buildRoadmapSection(
  meta: (typeof RISK_META)[RiskLevel],
  safeWindow: ReturnType<typeof selectSafeOutdoorWindow>,
  reductionPct: number
): NonNullable<AirPlan["roadmap"]> {
  return [
    {
      phase: "now",
      title: "Immediate Protection",
      goal: "Cut peak exposure right now",
      steps: [
        {
          id: "rb-now-1",
          action: meta.action,
          when: "Next 30 minutes",
          who: "All members",
          why: meta.reason,
          impact_badge: `-${reductionPct}% dose`,
          effort: "easy",
          cost: "free",
        },
      ],
    },
    {
      phase: "today",
      title: "Today's Cleaner Routine",
      goal: "Shift outdoor time to cleaner hours",
      steps: [
        {
          id: "rb-today-1",
          action: `Complete outdoor errands between ${safeWindow.start} and ${safeWindow.end}`,
          when: `${safeWindow.start} - ${safeWindow.end}`,
          who: "Household",
          why: safeWindow.reason,
          impact_badge: `${safeWindow.expected_pm25} µg/m³`,
          effort: "easy",
          cost: "free",
        },
      ],
    },
  ];
}

function buildIndoorSteps(setup: "hepa_purifier" | "natural_ventilation") {
  return {
    setup,
    steps: [
      {
        action:
          setup === "hepa_purifier"
            ? "Run HEPA purifier continuously in primary bedroom"
            : "Keep windows sealed during morning/evening peaks and damp-dust",
        when: "All day",
        cost: (setup === "hepa_purifier" ? "medium" : "free") as "medium" | "free",
      },
      {
        action: "Use exhaust fan while cooking and avoid incense smoke indoors",
        when: "Meal times",
        cost: "free" as const,
      },
    ],
  };
}

function buildMemberGuidance(vulnerabilities: string[] | undefined, risk: RiskLevel) {
  return resolveMemberKeys(vulnerabilities).map((member) => {
    const g = MEMBER_GUIDANCE_TABLE[member][risk];
    return {
      member,
      outdoor_limit: g.limit,
      mask_advice: g.mask,
      key_tips: g.tips,
      warning_signs: g.signs,
    };
  });
}

function computeFallbackImpact(
  input: FallbackPlanInput,
  safeWindow: ReturnType<typeof selectSafeOutdoorWindow>,
  commute: TransportMode,
  pm25: number
) {
  const forecast = input.hourlyForecast ?? [];
  const impact = computeDailyImpactSummary({
    hourlyPm25: forecast.length > 0 ? forecast.map((h) => h.pm25) : [pm25],
    hourlyTimes: forecast.map((h) => h.time),
    safeOutdoorWindow: { start: safeWindow.start, end: safeWindow.end },
    commuteMode: commute,
    vulnerabilities: input.householdProfile?.vulnerabilities,
  });
  return impact.hasForecast ? impact.computedReductionPct : 25;
}

function computeFallbackContext(input: FallbackPlanInput) {
  const aqi = input.aqi ?? 140;
  const risk = getHeroRiskMeta(undefined, aqi, input.scale ?? "US_AQI").level;
  const pm25 = input.pollutants?.pm25 ?? 55;
  const safeWindow = selectSafeOutdoorWindow(input.hourlyForecast, pm25, risk);
  const setup: "hepa_purifier" | "natural_ventilation" =
    input.householdProfile?.indoorSetup === "hepa_purifier"
      ? "hepa_purifier"
      : "natural_ventilation";
  const commute = resolveCommuteMode(input.householdProfile?.commute);
  return {
    aqi,
    risk,
    meta: RISK_META[risk],
    safeWindow,
    setup,
    commute,
    reductionPct: computeFallbackImpact(input, safeWindow, commute, pm25),
    cigsSaved: Math.max(0, cigarettesEquivalent(pm25) - cigarettesEquivalent(pm25 * 0.6)),
    co2Saved: co2eSavedKg(10, commute === "metro" ? "car" : commute, "metro"),
    cityLabel: (input.location || "your area").split(",")[0],
  };
}

export function buildRuleBasedFallbackPlan(input: FallbackPlanInput): AirPlan {
  const ctx = computeFallbackContext(input);

  return {
    source: "rule-based",
    status: {
      risk_level: ctx.risk,
      headline: ctx.meta.headline,
      plain_explanation: `${ctx.meta.explanation} (${ctx.cityLabel} AQI ${ctx.aqi}).`,
      main_concern: resolveMainConcern(input.pollutants),
    },
    do_this_now: { action: ctx.meta.action, reason: ctx.meta.reason },
    safe_outdoor_window: ctx.safeWindow,
    member_guidance: buildMemberGuidance(input.householdProfile?.vulnerabilities, ctx.risk),
    daily_routine: buildDailyRoutineSection({
      risk: ctx.risk,
      safeWindow: ctx.safeWindow,
      setup: ctx.setup,
      reductionPct: ctx.reductionPct,
      cigsSaved: ctx.cigsSaved,
    }),
    indoor_air_plan: buildIndoorSteps(ctx.setup),
    commute_plan: {
      mode: ctx.commute,
      best_departure: ctx.safeWindow.start,
      protection: ctx.risk === "low" ? "Optional mask on busy roads" : "Fitted N95 mask",
      tips: ["Prefer metro or closed-window transit during high AQI"],
    },
    roadmap: buildRoadmapSection(ctx.meta, ctx.safeWindow, ctx.reductionPct),
    sustainable_swaps: [
      {
        from_habit: "Solo road commute in traffic",
        to_habit: "Metro or shared low-emission transit",
        benefit_to_air: `Saves ~${ctx.co2Saved.toFixed(1)} kg CO2e per 10 km`,
        benefit_to_family: "Lower roadside PM2.5 inhalation",
        effort: "medium",
      },
    ],
    impact_summary: {
      headline: `Estimated ${ctx.reductionPct}% lower daily PM2.5 dose with these actions`,
      estimated_exposure_reduction_pct: ctx.reductionPct,
      assumptions: "Rule-based estimate from hourly PM2.5, indoor setup, and commute math.",
      community_note: `${ctx.cityLabel} advisory: AQI ${ctx.aqi}. Shift outdoor errands to ${ctx.safeWindow.start}-${ctx.safeWindow.end} and protect sensitive family members.`,
    },
    safety_note: ctx.meta.safetyNote,
    data_confidence: input.hourlyForecast?.length ? "medium" : "low",
  };
}
