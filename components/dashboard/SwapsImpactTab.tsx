"use client";

import { useState } from "react";
import { evaluateDoNoHarm } from "@/lib/doNoHarm";
import {
  computeDailyImpactSummary,
  computeWhatIfImpact,
  type DailyImpactSummaryInput,
  type DailyImpactSummaryResult,
  type WhatIfToggles,
} from "@/lib/impactMath";
import { getContentLangAttr, type SupportedLanguage } from "@/lib/validation";
import type { AirPlan, HourlyTimelinePoint, UserProfileState } from "@/types/airPlan";
import SwapsWhatIfPanel, { type WhatIfKey } from "./SwapsWhatIfPanel";

interface SwapsImpactTabProps {
  aiPlan: AirPlan;
  userProfile?: UserProfileState;
  hourlyTimeline?: HourlyTimelinePoint[];
  copiedNotice: boolean;
  onCopyCommunityNote: (note?: string) => void;
  language?: SupportedLanguage;
}

const INITIAL_WHAT_IF: WhatIfToggles = { purifier: false, cleanWindow: false, metro: false };
const roundTo = (val: number, decimals: number): number => Number(val.toFixed(decimals));

function ImpactInNumbersRow({ impact }: { impact: DailyImpactSummaryResult }) {
  const metrics = [
    `≈ ${roundTo(impact.cigarettesAvoided, 1)} cigarettes avoided today`,
    `${Math.round(impact.pm25NotInhaledUg)} µg PM2.5 not inhaled`,
    `${roundTo(impact.co2eSavedKg, 2)} kg CO2e saved`,
  ];

  return (
    <div className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-bold text-on-surface">Impact in numbers</span>
        <span className="text-[11px] text-on-surface-variant">
          Awareness estimate, not medical advice
        </span>
      </div>
      {impact.hasForecast ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
          {metrics.map((label) => (
            <div
              key={label}
              className="px-2.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/60"
            >
              <p className="text-xs font-semibold text-primary">{label}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-on-surface-variant text-center py-2">Forecast unavailable</p>
      )}
    </div>
  );
}

function SustainableSwapsCard({ swaps }: { swaps: NonNullable<AirPlan["sustainable_swaps"]> }) {
  return (
    <div className="lg:col-span-7 bg-surface-container-lowest rounded-3xl p-6 shadow-xs border border-outline-variant flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-xl bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed-variant"
        >
          <span className="material-symbols-outlined text-2xl">swap_horiz</span>
        </div>
        <div>
          <h3
            id="tab-heading-sustainable-swaps"
            tabIndex={-1}
            className="text-base font-bold text-on-surface"
          >
            Sustainable Lifestyle Swaps
          </h3>
          <p className="text-xs text-on-surface-variant">
            Lower-emission habits tailored to your household
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {swaps.map((swap, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/70 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-on-surface-variant line-through">
                From: {swap.from_habit}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-lowest text-xs font-semibold capitalize border border-outline-variant">
                Effort: {swap.effort}
              </span>
            </div>
            <span className="text-xs font-bold text-on-surface">To: {swap.to_habit}</span>
            <p className="text-xs text-on-surface-variant">{swap.benefit_to_family}</p>
            <p className="text-xs text-primary font-medium">{swap.benefit_to_air}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ImpactSummaryCard({
  aiPlan,
  whatIf,
  onToggleWhatIf,
  baselineImpact,
  activeImpact,
  guardReason,
  copiedNotice,
  onCopyCommunityNote,
}: {
  aiPlan: AirPlan;
  whatIf: WhatIfToggles;
  onToggleWhatIf: (key: WhatIfKey) => void;
  baselineImpact: DailyImpactSummaryResult;
  activeImpact: DailyImpactSummaryResult;
  guardReason?: string | null;
  copiedNotice: boolean;
  onCopyCommunityNote: (note?: string) => void;
}) {
  const summary = aiPlan.impact_summary;
  return (
    <div className="lg:col-span-5 bg-surface-container rounded-3xl p-6 shadow-xs border border-outline-variant flex flex-col justify-between gap-5">
      <div className="flex flex-col gap-4">
        <span className="text-base font-bold text-on-surface">Impact Summary</span>
        {summary ? (
          <>
            <div className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant flex flex-col items-center text-center gap-2">
              <span className="text-3xl font-bold text-primary font-headline">
                ~{summary.estimated_exposure_reduction_pct}%
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                AI estimate
              </span>
              <span className="text-xs font-semibold text-on-surface">{summary.headline}</span>
            </div>
            <ImpactInNumbersRow impact={activeImpact} />
            <SwapsWhatIfPanel
              toggles={whatIf}
              onToggle={onToggleWhatIf}
              before={baselineImpact}
              after={activeImpact}
              guardReason={guardReason}
            />
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant text-xs text-on-surface-variant space-y-2.5">
              <p>
                <strong>Assumptions (Estimated):</strong> {summary.assumptions}
              </p>
              <p>
                <strong>Community Effect:</strong> {summary.community_note}
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => onCopyCommunityNote(summary.community_note)}
                className="flex-1 h-10 rounded-full bg-secondary text-on-secondary text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                type="button"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {copiedNotice ? "check" : "content_copy"}
                </span>
                <span>{copiedNotice ? "Copied Note!" : "Copy Community Note"}</span>
              </button>
              <span className="sr-only" aria-live="polite">
                {copiedNotice ? "Community note copied to clipboard." : ""}
              </span>
            </div>
          </>
        ) : (
          <p className="text-xs text-on-surface-variant">
            Recalibrate plan to view updated impact summary.
          </p>
        )}
      </div>
    </div>
  );
}

export default function SwapsImpactTab({
  aiPlan,
  userProfile,
  hourlyTimeline,
  copiedNotice,
  onCopyCommunityNote,
  language,
}: SwapsImpactTabProps) {
  const [whatIf, setWhatIf] = useState<WhatIfToggles>(INITIAL_WHAT_IF);
  const [guardReason, setGuardReason] = useState<string | null>(null);
  const baseInput: DailyImpactSummaryInput = {
    hourlyPm25: hourlyTimeline?.map((point) => point.pm25),
    hourlyTimes: hourlyTimeline?.map((point) => point.time),
    safeOutdoorWindow: aiPlan.safe_outdoor_window,
    commuteMode: userProfile?.householdProfile?.commute,
    vulnerabilities: userProfile?.householdProfile?.vulnerabilities,
  };
  const baselineImpact = computeDailyImpactSummary(baseInput);
  const activeImpact = computeWhatIfImpact(baseInput, baselineImpact, whatIf);
  const handleToggleWhatIf = (key: WhatIfKey) => {
    const nextVal = !whatIf[key];
    if (key === "cleanWindow" && nextVal && aiPlan.safe_outdoor_window) {
      const guard = evaluateDoNoHarm({
        baselinePm25: userProfile?.pollutants?.pm25,
        recommendedPm25: aiPlan.safe_outdoor_window.expected_pm25,
        hourlyForecast: hourlyTimeline,
        vulnerabilities: userProfile?.householdProfile?.vulnerabilities,
      });
      if (!guard.safe && guard.reason) {
        setGuardReason(guard.reason);
        return;
      }
    }
    setGuardReason(null);
    setWhatIf((prev) => ({ ...prev, [key]: nextVal }));
  };

  return (
    <section
      lang={getContentLangAttr(language)}
      className="flex flex-col gap-6 w-full animate-fade-in"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full items-stretch">
        <SustainableSwapsCard swaps={aiPlan?.sustainable_swaps || []} />
        <ImpactSummaryCard
          aiPlan={aiPlan}
          whatIf={whatIf}
          onToggleWhatIf={handleToggleWhatIf}
          baselineImpact={baselineImpact}
          activeImpact={activeImpact}
          guardReason={guardReason}
          copiedNotice={copiedNotice}
          onCopyCommunityNote={onCopyCommunityNote}
        />
      </div>
    </section>
  );
}
