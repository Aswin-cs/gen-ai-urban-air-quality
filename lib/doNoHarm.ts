import { OUTDOOR_SHIFT_HOURS, pm25InhaledUg, type ImpactMember } from "./impactMath";
import type { AirPlan } from "@/types/airPlan";

export interface MemberExposureCheck {
  member: ImpactMember;
  sensitive: boolean;
  baselineUg: number;
  recommendedUg: number;
  exceedsSensitiveCeiling: boolean;
  worseThanBaseline: boolean;
}

export interface DoNoHarmInput {
  baselinePm25?: number;
  recommendedPm25?: number;
  hourlyForecast?: Array<{ time?: string; pm25?: number }>;
  vulnerabilities?: string[];
  hours?: number;
}

export interface DoNoHarmResult {
  safe: boolean;
  adjusted: boolean;
  reason?: string;
  evaluations: MemberExposureCheck[];
}

const SENSITIVE_PM25_CEILING = 55;

function resolveMembersAndSensitivity(vulnerabilities?: string[]): {
  members: ImpactMember[];
  sensitive: boolean;
} {
  if (!vulnerabilities || vulnerabilities.length === 0) {
    return { members: [], sensitive: false };
  }
  const set = new Set<ImpactMember>();
  let sensitive = false;
  for (const raw of vulnerabilities) {
    const v = raw.toLowerCase();
    if (v.includes("child")) set.add("child");
    else if (v.includes("senior")) set.add("senior");
    else if (v.includes("asthma") || v.includes("heart") || v.includes("lung")) {
      sensitive = true;
      set.add("adult");
    } else {
      set.add("adult");
    }
  }
  return { members: Array.from(set), sensitive };
}

function resolveBaselinePm25(input: DoNoHarmInput): number | undefined {
  if (typeof input.baselinePm25 === "number" && Number.isFinite(input.baselinePm25)) {
    return input.baselinePm25;
  }
  const valid = (input.hourlyForecast ?? [])
    .map((h) => h.pm25)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (valid.length === 0) return undefined;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

/**
 * Evaluates whether a recommended PM2.5 exposure is safe (not worse than baseline,
 * and respecting stricter ceilings for sensitive household members).
 */
export function evaluateDoNoHarm(input: DoNoHarmInput): DoNoHarmResult {
  const { members, sensitive } = resolveMembersAndSensitivity(input.vulnerabilities);
  if (members.length === 0) {
    return { safe: true, adjusted: false, evaluations: [] };
  }

  const baseline = resolveBaselinePm25(input);
  const recommended = input.recommendedPm25;
  if (baseline === undefined || typeof recommended !== "number" || !Number.isFinite(recommended)) {
    return { safe: true, adjusted: false, evaluations: [] };
  }

  const hours = input.hours ?? OUTDOOR_SHIFT_HOURS;
  const evaluations: MemberExposureCheck[] = members.map((member) => {
    const baselineUg = pm25InhaledUg(baseline, hours, member);
    const recommendedUg = pm25InhaledUg(recommended, hours, member);
    const worseThanBaseline = recommendedUg > baselineUg;
    const exceedsSensitiveCeiling =
      (sensitive || member === "child" || member === "senior") &&
      recommended > SENSITIVE_PM25_CEILING &&
      recommended >= baseline;
    return {
      member,
      sensitive,
      baselineUg,
      recommendedUg,
      exceedsSensitiveCeiling,
      worseThanBaseline,
    };
  });

  const failing = evaluations.find((e) => e.worseThanBaseline || e.exceedsSensitiveCeiling);
  if (!failing) {
    return { safe: true, adjusted: false, evaluations };
  }

  const reason = failing.worseThanBaseline
    ? `Do-no-harm guard: recommended PM2.5 dose (${failing.recommendedUg} µg) exceeds baseline (${failing.baselineUg} µg) for ${failing.member}.`
    : `Do-no-harm guard: PM2.5 (${Math.round(recommended)} µg/m³) exceeds safe threshold for sensitive ${failing.member} members.`;

  return { safe: false, adjusted: true, reason, evaluations };
}

/**
 * Enforces the do-no-harm exposure guard on a generated or auto-updated AirPlan.
 * If the recommended outdoor window would increase exposure for any household member,
 * marks the window unavailable and records the explanation.
 */
export function enforceDoNoHarmOnPlan<T extends AirPlan>(
  plan: T,
  ctx: {
    baselinePm25?: number;
    hourlyForecast?: Array<{ time?: string; pm25?: number }>;
    vulnerabilities?: string[];
  }
): { plan: T; guard: DoNoHarmResult } {
  const win = plan.safe_outdoor_window;
  if (!win || !win.available) {
    return { plan, guard: { safe: true, adjusted: false, evaluations: [] } };
  }

  const guard = evaluateDoNoHarm({
    baselinePm25: ctx.baselinePm25,
    recommendedPm25: win.expected_pm25,
    hourlyForecast: ctx.hourlyForecast,
    vulnerabilities: ctx.vulnerabilities,
  });

  if (guard.safe || !guard.reason) {
    return { plan, guard };
  }

  const updatedPlan: T = {
    ...plan,
    safe_outdoor_window: {
      ...win,
      available: false,
      reason: `${guard.reason} Outdoor window marked unavailable for safety.`,
    },
    safety_note: plan.safety_note ? `${plan.safety_note} ${guard.reason}` : guard.reason,
  };
  return { plan: updatedPlan, guard };
}
