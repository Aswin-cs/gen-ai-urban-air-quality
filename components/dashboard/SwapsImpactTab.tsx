"use client";

import { useState } from "react";
import {
  co2eSavedKg,
  computeDailyImpactSummary,
  type DailyImpactSummaryInput,
  type DailyImpactSummaryResult,
} from "@/lib/impactMath";
import type { AirPlan, HourlyTimelinePoint, UserProfileState } from "@/types/airPlan";

interface SwapsImpactTabProps {
  aiPlan: AirPlan;
  userProfile?: UserProfileState;
  hourlyTimeline?: HourlyTimelinePoint[];
  copiedNotice: boolean;
  onCopyCommunityNote: (note?: string) => void;
}

type WhatIfKey = "purifier" | "cleanWindow" | "metro";
type WhatIfState = Record<WhatIfKey, boolean>;

const INITIAL_WHAT_IF: WhatIfState = {
  purifier: false,
  cleanWindow: false,
  metro: false,
};

const WHAT_IF_OPTIONS: ReadonlyArray<{ key: WhatIfKey; label: string }> = [
  { key: "purifier", label: "run purifier at night" },
  { key: "cleanWindow", label: "shift outdoor activity to the clean window" },
  { key: "metro", label: "take metro instead of car" },
];

const WHAT_IF_CAR_TO_METRO_KM = 10;

function formatCigarettes(val: number): number {
  return Number(val.toFixed(1));
}

function formatCo2e(val: number): number {
  return Number(val.toFixed(2));
}

function computeWhatIfImpact(
  baseInput: DailyImpactSummaryInput,
  toggles: WhatIfState
): DailyImpactSummaryResult {
  const extraPct =
    (toggles.purifier ? 18 : 0) + (toggles.cleanWindow ? 15 : 0) + (toggles.metro ? 5 : 0);
  const adjustedPct = Math.min(100, (baseInput.reductionPercentage ?? 0) + extraPct);
  const adjusted = computeDailyImpactSummary({
    ...baseInput,
    reductionPercentage: adjustedPct,
  });
  const metroBonus = toggles.metro ? co2eSavedKg(WHAT_IF_CAR_TO_METRO_KM, "car", "metro") : 0;
  return {
    cigarettesAvoided: adjusted.cigarettesAvoided,
    pm25NotInhaledUg: adjusted.pm25NotInhaledUg,
    co2eSavedKg: Number((adjusted.co2eSavedKg + metroBonus).toFixed(6)),
  };
}

function ImpactInNumbersRow({ impact }: { impact: DailyImpactSummaryResult }) {
  const cigarettesText = formatCigarettes(impact.cigarettesAvoided);
  const pm25Text = Math.round(impact.pm25NotInhaledUg);
  const co2eText = formatCo2e(impact.co2eSavedKg);

  return (
    <div className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-bold text-on-surface">Impact in numbers</span>
        <span className="text-[11px] text-on-surface-variant">
          Awareness estimate, not medical advice
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
        <div className="px-2.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/60">
          <p className="text-xs font-semibold text-primary">
            ≈ {cigarettesText} cigarettes avoided today
          </p>
        </div>
        <div className="px-2.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/60">
          <p className="text-xs font-semibold text-primary">{pm25Text} µg PM2.5 not inhaled</p>
        </div>
        <div className="px-2.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/60">
          <p className="text-xs font-semibold text-primary">{co2eText} kg CO2e saved</p>
        </div>
      </div>
    </div>
  );
}

function WhatIfPanel({
  toggles,
  onToggle,
  before,
  after,
}: {
  toggles: WhatIfState;
  onToggle: (key: WhatIfKey) => void;
  before: DailyImpactSummaryResult;
  after: DailyImpactSummaryResult;
}) {
  const hasActive = toggles.purifier || toggles.cleanWindow || toggles.metro;
  const cigDiff = formatCigarettes(after.cigarettesAvoided - before.cigarettesAvoided);
  const pm25Diff = Math.round(after.pm25NotInhaledUg - before.pm25NotInhaledUg);
  const co2eDiff = formatCo2e(after.co2eSavedKg - before.co2eSavedKg);
  const liveAnnouncement = hasActive
    ? `Simulated impact: ${formatCigarettes(after.cigarettesAvoided)} cigarettes avoided (+${cigDiff}), ${Math.round(after.pm25NotInhaledUg)} µg PM2.5 not inhaled (+${pm25Diff} µg), ${formatCo2e(after.co2eSavedKg)} kg CO2e saved (+${co2eDiff} kg).`
    : "Showing baseline daily impact numbers.";

  return (
    <div className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant flex flex-col gap-2.5">
      <span className="text-xs font-bold text-on-surface">What if I...</span>
      <div className="flex flex-wrap gap-2">
        {WHAT_IF_OPTIONS.map((opt) => {
          const active = toggles[opt.key];
          return (
            <button
              key={opt.key}
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => onToggle(opt.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? "bg-primary text-on-primary border-primary"
                  : "bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {hasActive && (
        <div className="text-[11px] text-on-surface-variant bg-surface-container-low rounded-xl px-3 py-2 border border-outline-variant/60 flex flex-wrap gap-x-3 gap-y-1">
          <span>
            Before → After: {formatCigarettes(before.cigarettesAvoided)} →{" "}
            {formatCigarettes(after.cigarettesAvoided)} cig (+{cigDiff})
          </span>
          <span>
            {Math.round(before.pm25NotInhaledUg)} → {Math.round(after.pm25NotInhaledUg)} µg PM2.5 (+
            {pm25Diff} µg)
          </span>
          <span>
            {formatCo2e(before.co2eSavedKg)} → {formatCo2e(after.co2eSavedKg)} kg CO2e (+{co2eDiff}{" "}
            kg)
          </span>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </p>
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
          <h3 className="text-base font-bold text-on-surface">Sustainable Lifestyle Swaps</h3>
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
  copiedNotice,
  onCopyCommunityNote,
}: {
  aiPlan: AirPlan;
  whatIf: WhatIfState;
  onToggleWhatIf: (key: WhatIfKey) => void;
  baselineImpact: DailyImpactSummaryResult;
  activeImpact: DailyImpactSummaryResult;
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
              <span className="text-xs font-semibold text-on-surface">{summary.headline}</span>
            </div>
            <ImpactInNumbersRow impact={activeImpact} />
            <WhatIfPanel
              toggles={whatIf}
              onToggle={onToggleWhatIf}
              before={baselineImpact}
              after={activeImpact}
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
}: SwapsImpactTabProps) {
  const [whatIf, setWhatIf] = useState<WhatIfState>(INITIAL_WHAT_IF);
  const baseInput: DailyImpactSummaryInput = {
    currentPm25: userProfile?.pollutants?.pm25,
    hourlyPm25: hourlyTimeline?.map((point) => point.pm25),
    reductionPercentage: aiPlan.impact_summary?.estimated_exposure_reduction_pct,
    commuteMode: userProfile?.householdProfile?.commute,
    vulnerabilities: userProfile?.householdProfile?.vulnerabilities,
  };
  const baselineImpact = computeDailyImpactSummary(baseInput);
  const activeImpact = computeWhatIfImpact(baseInput, whatIf);
  const handleToggleWhatIf = (key: WhatIfKey) =>
    setWhatIf((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <section className="flex flex-col gap-6 w-full animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full items-stretch">
        <SustainableSwapsCard swaps={aiPlan?.sustainable_swaps || []} />
        <ImpactSummaryCard
          aiPlan={aiPlan}
          whatIf={whatIf}
          onToggleWhatIf={handleToggleWhatIf}
          baselineImpact={baselineImpact}
          activeImpact={activeImpact}
          copiedNotice={copiedNotice}
          onCopyCommunityNote={onCopyCommunityNote}
        />
      </div>
    </section>
  );
}
