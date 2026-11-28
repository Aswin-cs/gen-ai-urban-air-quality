"use client";

import type { DashboardTab } from "@/hooks/useDashboardUi";
import type { AirPlan } from "@/types/airPlan";

const VERDICT_BADGE_CLASSES: Record<string, string> = {
  keep: "bg-secondary-container text-on-secondary-container",
  shift: "bg-tertiary-fixed text-on-tertiary-fixed",
  avoid: "bg-error-container text-on-error-container",
};

interface ExposureProtectionSidebarProps {
  aiPlan: AirPlan;
  onNavigateTab: (tab: DashboardTab) => void;
}

export default function ExposureProtectionSidebar({
  aiPlan,
  onNavigateTab,
}: ExposureProtectionSidebarProps) {
  return (
    <div className="lg:col-span-4 bg-surface-container rounded-3xl p-6 shadow-xs border border-outline-variant flex flex-col justify-between gap-4">
      <div className="flex flex-col gap-4">
        {aiPlan?.impact_summary && (
          <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center font-bold text-sm shrink-0">
              ~{aiPlan.impact_summary.estimated_exposure_reduction_pct}%
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Estimated Protection
              </span>
              <span className="text-xs font-semibold text-on-surface leading-snug">
                {aiPlan.impact_summary.headline}
              </span>
            </div>
          </div>
        )}

        {aiPlan?.outdoor_window_review && aiPlan.outdoor_window_review.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              Your Usual Windows Review
            </span>
            {aiPlan.outdoor_window_review.map((rev, idx) => (
              <div
                key={idx}
                className="p-3 bg-surface-container-lowest rounded-2xl border border-outline-variant flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-on-surface">
                    {rev.usual_activity}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                      VERDICT_BADGE_CLASSES[rev.verdict] || VERDICT_BADGE_CLASSES.avoid
                    }`}
                  >
                    {rev.verdict}
                  </span>
                </div>
                <span className="text-xs text-on-surface-variant leading-snug">
                  {rev.suggestion}
                </span>
              </div>
            ))}
          </div>
        )}

        {aiPlan?.member_guidance && aiPlan.member_guidance.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Member Outdoor Limits
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab("indoor-air-lab")}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                View all tips
              </button>
            </div>
            {aiPlan.member_guidance.map((mg, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-container-lowest rounded-xl border border-outline-variant text-xs"
              >
                <span className="font-semibold text-on-surface capitalize">
                  {mg.member.replace("_", " ")}
                </span>
                <span className="text-secondary font-medium truncate max-w-[165px]">
                  {mg.outdoor_limit}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onNavigateTab("roadmap")}
        className="w-full h-10 rounded-full bg-primary text-on-primary text-xs font-semibold flex items-center justify-center gap-2 shadow-2xs hover:opacity-95 transition-opacity cursor-pointer"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-lg">
          route
        </span>
        <span>Open Checkable Roadmap</span>
      </button>
    </div>
  );
}
