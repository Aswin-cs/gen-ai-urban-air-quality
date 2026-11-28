"use client";

import { formatTimeTo12Hour } from "@/lib/airQuality";
import type { AirPlan } from "@/types/airPlan";

type DailyRoutineItem = NonNullable<AirPlan["daily_routine"]>[number];

const ROUTINE_RISK_CLASSES: Record<string, string> = {
  severe: "bg-error-container text-on-error-container",
  high: "bg-error-container text-on-error-container",
  moderate: "bg-tertiary-fixed text-on-tertiary-fixed",
  low: "bg-secondary-container text-on-secondary-container",
};

interface DailyRoutineGridProps {
  routines: DailyRoutineItem[];
}

export default function DailyRoutineGrid({ routines }: DailyRoutineGridProps) {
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

            {routine.impact?.badge && (
              <div className="mt-4 p-2.5 rounded-2xl bg-surface-container flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-primary text-base shrink-0"
                >
                  insights
                </span>
                <span className="text-xs font-semibold text-on-surface">
                  {routine.impact.badge}
                </span>
                {routine.impact.estimated && (
                  <span className="text-xs text-on-surface-variant ml-auto">(est.)</span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
