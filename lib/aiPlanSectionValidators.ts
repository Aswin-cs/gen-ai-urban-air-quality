export type ValidationOutcome<T> = { ok: true; data: T } | { ok: false; error: string };

export const RISK_LEVELS = new Set(["low", "moderate", "high", "severe"]);
const MAIN_CONCERNS = new Set(["pm25", "pm10", "ozone", "no2", "mixed"]);
const MEMBERS = new Set([
  "young_children",
  "senior_citizens",
  "asthma_respiratory",
  "working_adult",
]);
const VERDICTS = new Set(["keep", "shift", "cancel"]);
const PERIODS = new Set(["morning", "afternoon", "evening", "night"]);

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

export function cleanStr(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  const cleaned = val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  return cleaned.length > maxLen ? null : cleaned;
}

export function readNum(val: unknown, min: number, max: number): number | null {
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  return val < min || val > max ? null : val;
}

export function readEnum(val: unknown, maxLen: number, allowed: Set<string>): string | null {
  const cleaned = cleanStr(val, maxLen);
  return cleaned && allowed.has(cleaned) ? cleaned : null;
}

export function readRequiredStr(val: unknown, maxLen: number): string | null {
  const cleaned = cleanStr(val, maxLen);
  return cleaned ? cleaned : null;
}

export function readStrArray(val: unknown, maxItems: number, maxLen: number): string[] | null {
  if (!Array.isArray(val) || val.length > maxItems) return null;
  const out: string[] = [];
  for (const item of val) {
    const s = cleanStr(item, maxLen);
    if (s === null) return null;
    out.push(s);
  }
  return out;
}

export function validateArraySection<T>(
  input: unknown,
  maxItems: number,
  lengthError: string,
  itemValidator: (item: unknown) => ValidationOutcome<T>
): ValidationOutcome<T[]> {
  if (!Array.isArray(input) || input.length > maxItems) {
    return { ok: false, error: lengthError };
  }
  const out: T[] = [];
  for (const item of input) {
    const res = itemValidator(item);
    if (!res.ok) return res;
    out.push(res.data);
  }
  return { ok: true, data: out };
}

export function validateStatus(input: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(input)) return { ok: false, error: "aiPlan.status is required." };
  const risk_level = readEnum(input.risk_level, 20, RISK_LEVELS);
  const headline = readRequiredStr(input.headline, 300);
  const plain_explanation = readRequiredStr(input.plain_explanation, 800);
  const main_concern = readEnum(input.main_concern, 20, MAIN_CONCERNS);
  if ([risk_level, headline, plain_explanation, main_concern].some((f) => f === null)) {
    return { ok: false, error: "aiPlan.status contains invalid or missing fields." };
  }
  return { ok: true, data: { risk_level, headline, plain_explanation, main_concern } };
}

export function validateDoThisNow(input: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(input)) return { ok: false, error: "aiPlan.do_this_now is required." };
  const action = readRequiredStr(input.action, 400);
  const reason = readRequiredStr(input.reason, 600);
  if (!action || !reason) {
    return { ok: false, error: "aiPlan.do_this_now requires action and reason." };
  }
  return { ok: true, data: { action, reason } };
}

export function validateSafeOutdoorWindow(
  input: unknown
): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(input)) {
    return { ok: false, error: "aiPlan.safe_outdoor_window is required." };
  }
  const start = cleanStr(input.start, 40);
  const end = cleanStr(input.end, 40);
  const reason = readRequiredStr(input.reason, 600);
  const expected_pm25 = readNum(input.expected_pm25, 0, 2000);
  const best_for = readStrArray(input.best_for, 10, 120);
  const valid =
    typeof input.available === "boolean" &&
    [start, end, reason, expected_pm25, best_for].every((v) => v !== null);
  if (!valid) {
    return { ok: false, error: "aiPlan.safe_outdoor_window contains invalid fields." };
  }
  return {
    ok: true,
    data: { available: input.available, start, end, reason, expected_pm25, best_for },
  };
}

export function validateMemberItem(m: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(m)) return { ok: false, error: "Invalid member_guidance entry." };
  const member = readEnum(m.member, 40, MEMBERS);
  const outdoor_limit = readRequiredStr(m.outdoor_limit, 240);
  const mask_advice = readRequiredStr(m.mask_advice, 300);
  const key_tips = readStrArray(m.key_tips, 15, 300);
  const warning_signs =
    m.warning_signs === undefined ? undefined : readStrArray(m.warning_signs, 15, 300);
  const missingReq = [member, outdoor_limit, mask_advice, key_tips].some((v) => v === null);
  if (missingReq || (m.warning_signs !== undefined && !warning_signs)) {
    return { ok: false, error: "aiPlan.member_guidance entry has invalid fields." };
  }
  return {
    ok: true,
    data: {
      member,
      outdoor_limit,
      mask_advice,
      key_tips,
      ...(warning_signs ? { warning_signs } : {}),
    },
  };
}

export function validateOutdoorReviewItem(r: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(r)) return { ok: false, error: "Invalid outdoor_window_review item." };
  const usual_activity = readRequiredStr(r.usual_activity, 200);
  const verdict = readEnum(r.verdict, 20, VERDICTS);
  const suggestion = readRequiredStr(r.suggestion, 400);
  if (!usual_activity || !verdict || !suggestion) {
    return { ok: false, error: "Invalid outdoor_window_review fields." };
  }
  return { ok: true, data: { usual_activity, verdict, suggestion } };
}

export function validateDailyRoutineItem(d: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(d) || !isPlainObject(d.impact)) {
    return { ok: false, error: "Invalid daily_routine item." };
  }
  const period = readEnum(d.period, 20, PERIODS);
  const time_range = readRequiredStr(d.time_range, 100);
  const risk_level = readEnum(d.risk_level, 20, RISK_LEVELS);
  const instead_of = cleanStr(d.instead_of, 300);
  const do_this = readRequiredStr(d.do_this, 400);
  const why_it_matters = readRequiredStr(d.why_it_matters, 500);
  const badge = readRequiredStr(d.impact.badge, 120);
  const allValid =
    typeof d.impact.estimated === "boolean" &&
    [period, time_range, risk_level, instead_of, do_this, why_it_matters, badge].every(
      (v) => v !== null
    );
  if (!allValid) return { ok: false, error: "Invalid daily_routine entry fields." };
  return {
    ok: true,
    data: {
      period,
      time_range,
      risk_level,
      instead_of,
      do_this,
      why_it_matters,
      impact: { badge, estimated: d.impact.estimated },
    },
  };
}
