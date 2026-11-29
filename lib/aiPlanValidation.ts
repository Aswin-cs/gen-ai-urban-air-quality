import {
  cleanStr,
  isPlainObject,
  readEnum,
  readNum,
  readRequiredStr,
  readStrArray,
  validateArraySection,
  validateDailyRoutineItem,
  validateDoThisNow,
  validateMemberItem,
  validateOutdoorReviewItem,
  validateSafeOutdoorWindow,
  validateStatus,
  type ValidationOutcome,
} from "./aiPlanSectionValidators";

export { cleanStr, isPlainObject, readNum };

const INDOOR_SETUPS = new Set(["hepa_purifier", "natural_ventilation"]);
const COSTS = new Set(["free", "low", "medium"]);
const EFFORTS = new Set(["easy", "medium", "hard"]);
const PHASES = new Set(["now", "today", "this_week", "this_month"]);
const CONFIDENCES = new Set(["high", "medium", "low"]);
const PLAN_SOURCES = new Set(["ai", "rule-based"]);

function validateIndoorStepItem(s: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(s)) return { ok: false, error: "Invalid indoor_air_plan step." };
  const action = readRequiredStr(s.action, 400);
  const when = readRequiredStr(s.when, 120);
  const cost = readEnum(s.cost, 20, COSTS);
  if (!action || !when || !cost) {
    return { ok: false, error: "Invalid indoor_air_plan step fields." };
  }
  return { ok: true, data: { action, when, cost } };
}

function validateIndoorAirPlan(
  input: unknown
): ValidationOutcome<Record<string, unknown> | undefined> {
  if (input === undefined) return { ok: true, data: undefined };
  if (!isPlainObject(input) || !Array.isArray(input.steps) || input.steps.length > 20) {
    return { ok: false, error: "aiPlan.indoor_air_plan is invalid." };
  }
  const setup = readEnum(input.setup, 40, INDOOR_SETUPS);
  if (!setup) return { ok: false, error: "Invalid indoor_air_plan.setup." };
  const stepsCheck = validateArraySection(
    input.steps,
    20,
    "aiPlan.indoor_air_plan is invalid.",
    validateIndoorStepItem
  );
  if (!stepsCheck.ok) return stepsCheck;
  return { ok: true, data: { setup, steps: stepsCheck.data } };
}

function validateCommutePlan(
  input: unknown
): ValidationOutcome<Record<string, unknown> | undefined> {
  if (input === undefined) return { ok: true, data: undefined };
  if (!isPlainObject(input)) return { ok: false, error: "aiPlan.commute_plan must be an object." };
  const mode = readRequiredStr(input.mode, 100);
  const best_departure = readRequiredStr(input.best_departure, 120);
  const protection = readRequiredStr(input.protection, 300);
  const tips = readStrArray(input.tips, 15, 300);
  if (!mode || !best_departure || !protection || !tips) {
    return { ok: false, error: "Invalid commute_plan fields." };
  }
  return { ok: true, data: { mode, best_departure, protection, tips } };
}

function validateRoadmapStepItem(s: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(s)) return { ok: false, error: "Invalid roadmap step." };
  const id = readRequiredStr(s.id, 80);
  const action = readRequiredStr(s.action, 300);
  const when = readRequiredStr(s.when, 120);
  const who = readRequiredStr(s.who, 120);
  const why = readRequiredStr(s.why, 400);
  const impact_badge = cleanStr(s.impact_badge, 120);
  const effort = readEnum(s.effort, 20, EFFORTS);
  const cost = readEnum(s.cost, 20, COSTS);
  if ([id, action, when, who, why, impact_badge, effort, cost].some((v) => v === null)) {
    return { ok: false, error: "Invalid roadmap step fields." };
  }
  return { ok: true, data: { id, action, when, who, why, impact_badge, effort, cost } };
}

function validateRoadmapPhase(p: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(p) || !Array.isArray(p.steps) || p.steps.length > 25) {
    return { ok: false, error: "Invalid roadmap phase." };
  }
  const phase = readEnum(p.phase, 30, PHASES);
  const title = readRequiredStr(p.title, 200);
  const goal = readRequiredStr(p.goal, 400);
  if (!phase || !title || !goal) {
    return { ok: false, error: "Invalid roadmap phase metadata." };
  }
  const steps = validateArraySection(
    p.steps,
    25,
    "Invalid roadmap phase.",
    validateRoadmapStepItem
  );
  if (!steps.ok) return steps;
  return { ok: true, data: { phase, title, goal, steps: steps.data } };
}

function validateSwapItem(sw: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(sw)) return { ok: false, error: "Invalid sustainable_swaps entry." };
  const from_habit = readRequiredStr(sw.from_habit, 250);
  const to_habit = readRequiredStr(sw.to_habit, 250);
  const benefit_to_air = readRequiredStr(sw.benefit_to_air, 400);
  const benefit_to_family = readRequiredStr(sw.benefit_to_family, 400);
  const effort = readEnum(sw.effort, 20, EFFORTS);
  if ([from_habit, to_habit, benefit_to_air, benefit_to_family, effort].some((v) => v === null)) {
    return { ok: false, error: "Invalid sustainable_swaps fields." };
  }
  return { ok: true, data: { from_habit, to_habit, benefit_to_air, benefit_to_family, effort } };
}

function validateImpactSummary(input: unknown): ValidationOutcome<Record<string, unknown>> {
  if (!isPlainObject(input)) return { ok: false, error: "aiPlan.impact_summary is required." };
  const headline = readRequiredStr(input.headline, 400);
  const pct = readNum(input.estimated_exposure_reduction_pct, 0, 100);
  const assumptions = readRequiredStr(input.assumptions, 1000);
  const community_note = readRequiredStr(input.community_note, 600);
  if (!headline || pct === null || !assumptions || !community_note) {
    return { ok: false, error: "Invalid aiPlan.impact_summary fields." };
  }
  return {
    ok: true,
    data: { headline, estimated_exposure_reduction_pct: pct, assumptions, community_note },
  };
}

function validateCoreSections(input: Record<string, unknown>) {
  const status = validateStatus(input.status);
  if (!status.ok) return status;
  const doThisNow = validateDoThisNow(input.do_this_now);
  if (!doThisNow.ok) return doThisNow;
  const safeWindow = validateSafeOutdoorWindow(input.safe_outdoor_window);
  if (!safeWindow.ok) return safeWindow;
  const members = validateArraySection(
    input.member_guidance,
    10,
    "aiPlan.member_guidance must be an array of at most 10 entries.",
    validateMemberItem
  );
  if (!members.ok) return members;
  const routine = validateArraySection(
    input.daily_routine,
    8,
    "aiPlan.daily_routine must be an array of at most 8 items.",
    validateDailyRoutineItem
  );
  if (!routine.ok) return routine;
  return {
    ok: true as const,
    data: {
      status: status.data,
      do_this_now: doThisNow.data,
      safe_outdoor_window: safeWindow.data,
      member_guidance: members.data,
      daily_routine: routine.data,
    },
  };
}

function validateOptionalSections(input: Record<string, unknown>) {
  const review =
    input.outdoor_window_review === undefined
      ? ({ ok: true, data: undefined } as const)
      : validateArraySection(
          input.outdoor_window_review,
          15,
          "aiPlan.outdoor_window_review exceeds limits.",
          validateOutdoorReviewItem
        );
  if (!review.ok) return review;
  const indoor = validateIndoorAirPlan(input.indoor_air_plan);
  if (!indoor.ok) return indoor;
  const commute = validateCommutePlan(input.commute_plan);
  if (!commute.ok) return commute;
  return {
    ok: true as const,
    data: { review: review.data, indoor: indoor.data, commute: commute.data },
  };
}

function validateActionableSections(input: Record<string, unknown>) {
  const roadmap = validateArraySection(
    input.roadmap,
    8,
    "aiPlan.roadmap must be an array of at most 8 phases.",
    validateRoadmapPhase
  );
  if (!roadmap.ok) return roadmap;
  const swaps = validateArraySection(
    input.sustainable_swaps,
    12,
    "aiPlan.sustainable_swaps must have at most 12 entries.",
    validateSwapItem
  );
  if (!swaps.ok) return swaps;
  const impact = validateImpactSummary(input.impact_summary);
  if (!impact.ok) return impact;
  const safety_note = readRequiredStr(input.safety_note, 1000);
  const data_confidence = readEnum(input.data_confidence, 20, CONFIDENCES);
  if (!safety_note || !data_confidence) {
    return { ok: false as const, error: "Invalid safety_note or data_confidence." };
  }
  return {
    ok: true as const,
    data: {
      roadmap: roadmap.data,
      sustainable_swaps: swaps.data,
      impact_summary: impact.data,
      safety_note,
      data_confidence,
    },
  };
}

export function validateAiPlanPayload(
  input: unknown
): { ok: true; plan: Record<string, unknown> } | { ok: false; error: string } {
  if (!isPlainObject(input)) return { ok: false, error: "aiPlan must be an object." };
  const core = validateCoreSections(input);
  if (!core.ok) return core;
  const opt = validateOptionalSections(input);
  if (!opt.ok) return opt;
  const act = validateActionableSections(input);
  if (!act.ok) return act;
  const source = input.source === undefined ? undefined : readEnum(input.source, 20, PLAN_SOURCES);
  if (input.source !== undefined && !source) {
    return { ok: false, error: "Invalid aiPlan.source." };
  }

  return {
    ok: true,
    plan: {
      ...(source ? { source } : {}),
      ...core.data,
      ...(opt.data.review ? { outdoor_window_review: opt.data.review } : {}),
      ...(opt.data.indoor ? { indoor_air_plan: opt.data.indoor } : {}),
      ...(opt.data.commute ? { commute_plan: opt.data.commute } : {}),
      ...act.data,
    },
  };
}
