"use client";

import { Calendar, Wind } from "lucide-react";
import TripDayDetailPanel from "./TripDayDetailPanel";
import { formatShortDate, getRiskMeta, type TripPlanResponse } from "./tripPlanUtils";

function TripDayTabList({
  days,
  safeDayIdx,
  onSelectDay,
}: {
  days: TripPlanResponse["days"];
  safeDayIdx: number;
  onSelectDay: (idx: number) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Trip days"
      className="flex items-center gap-2 overflow-x-auto pb-1"
    >
      {days.map((d, idx) => {
        const isSelected = idx === safeDayIdx;
        const badge = getRiskMeta(d.risk_level);
        return (
          <button
            key={`${d.date}-${idx}`}
            id={`trip-day-tab-${idx}`}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls="trip-day-tabpanel"
            onClick={() => onSelectDay(idx)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              e.preventDefault();
              const delta = e.key === "ArrowRight" ? 1 : -1;
              const next = (idx + delta + days.length) % days.length;
              onSelectDay(next);
              document.getElementById(`trip-day-tab-${next}`)?.focus();
            }}
            className={`shrink-0 px-3.5 py-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 min-w-[140px] ${
              isSelected
                ? "bg-primary-container text-on-primary border-primary shadow-sm"
                : "bg-surface-container-lowest hover:bg-surface-container text-on-surface border-outline-variant"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isSelected ? "bg-surface-container-lowest" : badge.dot
              }`}
            />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold leading-tight">
                Day {idx + 1} • {formatShortDate(d.date)}
              </span>
              <span
                className={`text-xs truncate ${
                  isSelected ? "text-on-primary/85" : "text-on-surface-variant"
                }`}
              >
                {d.place.split(",")[0]}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

interface TripDaysPanelProps {
  plan: TripPlanResponse;
  selectedDayIdx: number;
  onSelectDay: (idx: number) => void;
}

export default function TripDaysPanel({ plan, selectedDayIdx, onSelectDay }: TripDaysPanelProps) {
  const safeDayIdx = Math.min(selectedDayIdx, Math.max(0, plan.days.length - 1));
  const activeDay = plan.days[safeDayIdx];

  return (
    <>
      {plan.days && plan.days.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-primary" aria-hidden="true" />
                Day-by-Day Exposure Plan
              </h3>
              <span className="text-xs text-on-surface-variant">
                Select a day to view morning-to-night guidance
              </span>
            </div>
            <TripDayTabList days={plan.days} safeDayIdx={safeDayIdx} onSelectDay={onSelectDay} />
          </div>
          {activeDay && <TripDayDetailPanel activeDay={activeDay} safeDayIdx={safeDayIdx} />}
        </div>
      )}

      {plan.better_options && plan.better_options.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
            <Wind className="w-4 h-4 text-secondary" aria-hidden="true" />
            Cleaner Alternatives &amp; Better Options
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {plan.better_options.map((opt, idx) => (
              <div
                key={idx}
                className="p-5 rounded-3xl bg-secondary-container/40 hover:bg-secondary-container/60 border border-secondary/25 shadow-2xs transition-all flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-secondary leading-snug">
                    {opt.suggestion}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container-lowest border border-secondary/25 text-xs font-bold text-secondary shrink-0">
                    {opt.expected_benefit} {opt.estimated ? "(Est.)" : ""}
                  </span>
                </div>
                <p className="text-xs text-on-surface leading-relaxed">{opt.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
