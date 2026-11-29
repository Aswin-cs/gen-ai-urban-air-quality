"use client";

import { formatTimeTo12Hour } from "@/lib/airQuality";
import { pm25InhaledUg, type ImpactMember } from "@/lib/impactMath";
import { getPeriodName } from "@/lib/validation";
import type { AirPlan, HourlyTimelinePoint } from "@/types/airPlan";

type DailyRoutineItem = NonNullable<AirPlan["daily_routine"]>[number];

const ROUTINE_RISK_CLASSES: Record<string, string> = {
  severe: "bg-error-container text-on-error-container",
  high: "bg-error-container text-on-error-container",
  moderate: "bg-tertiary-fixed text-on-tertiary-fixed",
  low: "bg-secondary-container text-on-secondary-container",
};

interface DailyRoutineGridProps {
  routines: DailyRoutineItem[];
  hourlyTimeline?: HourlyTimelinePoint[];
  cleanWindowPm25?: number;
  vulnerabilities?: string[];
}

function extractHourFromIso(timeStr: string): number | null {
  const match = timeStr.match(/T(\d{2}):/);
  if (match) return Number(match[1]);
  const parsed = new Date(timeStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getHours();
}

function parseClockToHours(token: string): number | null {
  const match = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? "0");
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  return hours + minutes / 60;
}

function parseRoutineDurationHours(timeRange?: string): number {
  if (!timeRange) return 2;
  const parts = timeRange.split(/\s*[-–—to]+\s*/i);
  if (parts.length < 2) return 2;
  const start = parseClockToHours(parts[0]);
  const end = parseClockToHours(parts[1]);
  if (start === null || end === null) return 2;
  const diff = end >= start ? end - start : 24 - start + end;
  return diff > 0 ? Math.min(12, diff) : 2;
}

function getForecastPm25ForPeriod(
  period: DailyRoutineItem["period"],
  hourlyTimeline?: HourlyTimelinePoint[]
): number | null {
  if (!hourlyTimeline || hourlyTimeline.length === 0) return null;
  const matching = hourlyTimeline.filter((point) => {
    if (!Number.isFinite(point.pm25) || point.pm25 < 0) return false;
    const hour = extractHourFromIso(point.time);
    return hour !== null && getPeriodName(hour) === period;
  });
  if (matching.length === 0) return null;
  const sum = matching.reduce((acc, item) => acc + item.pm25, 0);
  return sum / matching.length;
}

function resolveMemberTier(vulnerabilities?: string[]): ImpactMember {
  if (vulnerabilities?.includes("children")) return "child";
  if (vulnerabilities?.includes("seniors")) return "senior";
  return "adult";
}

function computeSavedPm25Ug(params: {
  routine: DailyRoutineItem;
  hourlyTimeline?: HourlyTimelinePoint[];
  cleanWindowPm25?: number;
  member: ImpactMember;
}): number | null {
  const { routine, hourlyTimeline, cleanWindowPm25, member } = params;
  if (
    typeof cleanWindowPm25 !== "number" ||
    !Number.isFinite(cleanWindowPm25) ||
    cleanWindowPm25 < 0
  ) {
    return null;
  }
  const periodPm25 = getForecastPm25ForPeriod(routine.period, hourlyTimeline);
  if (periodPm25 === null || periodPm25 <= cleanWindowPm25) return null;

  const hours = parseRoutineDurationHours(routine.time_range);
  const deltaInhaled =
    pm25InhaledUg(periodPm25, hours, member) - pm25InhaledUg(cleanWindowPm25, hours, member);
  const rounded = Math.round(deltaInhaled);
  return rounded > 0 ? rounded : null;
}

function RoutineCardImpact({
  routine,
  savedUg,
}: {
  routine: DailyRoutineItem;
  savedUg: number | null;
}) {
  if (!routine.impact?.badge && savedUg === null) return null;
  return (
    <div className="mt-4 flex flex-col gap-1.5">
      {routine.impact?.badge && (
        <div className="p-2.5 rounded-2xl bg-surface-container flex items-center gap-2">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-primary text-base shrink-0"
          >
            insights
          </span>
          <span className="text-xs font-semibold text-on-surface">{routine.impact.badge}</span>
          {routine.impact.estimated && (
            <span className="text-xs text-on-surface-variant ml-auto">(est.)</span>
          )}
        </div>
      )}
      {savedUg !== null && (
        <p className="text-[11px] font-medium text-primary px-1">
          Shifting this saves ≈ {savedUg} µg PM2.5
        </p>
      )}
    </div>
  );
}

export default function DailyRoutineGrid({
  routines,
  hourlyTimeline,
  cleanWindowPm25,
  vulnerabilities,
}: DailyRoutineGridProps) {
  const member = resolveMemberTier(vulnerabilities);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="material-symbols-outlined text-secondary text-2xl">
          schedule
        </span>
        <h3 className="text-lg font-bold text-on-surface">Daily Routine Plan</h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {routines.map((routine, idx) => (
          <div
            key={idx}
            className="bg-surface-container-lowest rounded-3xl p-5 shadow-xs border border-outline-variant flex flex-col justify-between hover:shadow-md transition-shadow"
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                    ROUTINE_RISK_CLASSES[routine.risk_level] || ROUTINE_RISK_CLASSES.low
                  }`}
                >
                  {routine.period} • {formatTimeTo12Hour(routine.time_range)}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                {routine.instead_of && (
                  <span className="text-xs text-on-surface-variant line-through">
                    Instead of: {routine.instead_of}
                  </span>
                )}
                <p className="text-xs font-bold text-on-surface leading-relaxed">
                  {routine.do_this}
                </p>
              </div>

              {routine.why_it_matters && (
                <details className="text-xs text-on-surface-variant">
                  <summary className="cursor-pointer font-semibold text-primary hover:underline">
                    Why it matters
                  </summary>
                  <p className="mt-1 leading-snug">{routine.why_it_matters}</p>
                </details>
              )}
            </div>

            <RoutineCardImpact
              routine={routine}
              savedUg={computeSavedPm25Ug({
                routine,
                hourlyTimeline,
                cleanWindowPm25,
                member,
              })}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
