"use client";

import type { DailyImpactSummaryResult, WhatIfToggles } from "@/lib/impactMath";

export type WhatIfKey = keyof WhatIfToggles;

const WHAT_IF_OPTIONS: ReadonlyArray<{ key: WhatIfKey; label: string }> = [
  { key: "purifier", label: "run purifier at night" },
  { key: "cleanWindow", label: "shift outdoor activity to the clean window" },
  { key: "metro", label: "take metro instead of car" },
];

const roundTo = (val: number, decimals: number): number => Number(val.toFixed(decimals));

function formatWhatIfAnnouncement(
  hasActive: boolean,
  before: DailyImpactSummaryResult,
  after: DailyImpactSummaryResult
): string {
  if (!before.hasForecast) return "Forecast unavailable.";
  if (!hasActive) return "Showing baseline daily impact numbers.";
  const cigDiff = roundTo(after.cigarettesAvoided - before.cigarettesAvoided, 1);
  const pm25Diff = Math.round(after.pm25NotInhaledUg - before.pm25NotInhaledUg);
  const co2eDiff = roundTo(after.co2eSavedKg - before.co2eSavedKg, 2);
  return `Simulated impact: ${roundTo(after.cigarettesAvoided, 1)} cigarettes avoided (+${cigDiff}), ${Math.round(after.pm25NotInhaledUg)} µg PM2.5 not inhaled (+${pm25Diff} µg), ${roundTo(after.co2eSavedKg, 2)} kg CO2e saved (+${co2eDiff} kg).`;
}

export default function SwapsWhatIfPanel({
  toggles,
  onToggle,
  before,
  after,
  guardReason,
}: {
  toggles: WhatIfToggles;
  onToggle: (key: WhatIfKey) => void;
  before: DailyImpactSummaryResult;
  after: DailyImpactSummaryResult;
  guardReason?: string | null;
}) {
  const hasActive = toggles.purifier || toggles.cleanWindow || toggles.metro;
  const cigDiff = roundTo(after.cigarettesAvoided - before.cigarettesAvoided, 1);
  const pm25Diff = Math.round(after.pm25NotInhaledUg - before.pm25NotInhaledUg);
  const co2eDiff = roundTo(after.co2eSavedKg - before.co2eSavedKg, 2);
  const liveAnnouncement = formatWhatIfAnnouncement(hasActive, before, after);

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
      {hasActive && before.hasForecast && (
        <div className="text-[11px] text-on-surface-variant bg-surface-container-low rounded-xl px-3 py-2 border border-outline-variant/60 flex flex-wrap gap-x-3 gap-y-1">
          <span>
            Before → After: {roundTo(before.cigarettesAvoided, 1)} →{" "}
            {roundTo(after.cigarettesAvoided, 1)} cig (+{cigDiff})
          </span>
          <span>
            {Math.round(before.pm25NotInhaledUg)} → {Math.round(after.pm25NotInhaledUg)} µg PM2.5 (+
            {pm25Diff} µg)
          </span>
          <span>
            {roundTo(before.co2eSavedKg, 2)} → {roundTo(after.co2eSavedKg, 2)} kg CO2e (+{co2eDiff}{" "}
            kg)
          </span>
        </div>
      )}
      {guardReason && (
        <p
          role="status"
          aria-live="polite"
          className="text-xs text-error bg-error-container/40 border border-error/25 rounded-xl px-3 py-2"
        >
          {guardReason}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </p>
    </div>
  );
}
