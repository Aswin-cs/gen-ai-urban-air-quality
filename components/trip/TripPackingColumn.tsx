"use client";

import { Backpack, CheckCircle2, Circle } from "lucide-react";
import { TripProgressBar, type TripPlanResponse } from "./tripPlanUtils";

const PACKING_BADGE_CLASSES: Record<string, string> = {
  must: "bg-error-container text-on-error-container",
  recommended: "bg-tertiary-fixed text-on-tertiary-fixed",
  optional: "bg-surface-container text-on-surface-variant",
};

export default function TripPackingColumn({
  sortedPackingList,
  checkedPacking,
  completedPackingCount,
  onTogglePacking,
}: {
  sortedPackingList: TripPlanResponse["packing_list"];
  checkedPacking: Set<string>;
  completedPackingCount: number;
  onTogglePacking: (item: string) => void;
}) {
  return (
    <div className="lg:col-span-4 flex flex-col gap-3.5">
      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
          <Backpack className="w-4 h-4 text-primary" aria-hidden="true" />
          Packing Checklist
        </h3>
        <TripProgressBar
          done={completedPackingCount}
          total={sortedPackingList.length}
          label="Packing checklist progress"
          accentClass="bg-secondary"
        />
      </div>

      <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant flex flex-col gap-2">
        {sortedPackingList.map((pkg, idx) => {
          const checked = checkedPacking.has(pkg.item);
          return (
            <button
              key={idx}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => onTogglePacking(pkg.item)}
              className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 cursor-pointer ${
                checked
                  ? "bg-secondary-container/40 border-secondary/25 opacity-75"
                  : "bg-surface-container-lowest border-outline-variant hover:border-primary/40"
              }`}
            >
              {checked ? (
                <CheckCircle2
                  className="w-4 h-4 text-secondary shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="w-4 h-4 text-on-surface-variant shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`text-xs font-semibold ${
                      checked ? "line-through text-on-surface-variant" : "text-on-surface"
                    }`}
                  >
                    {pkg.item}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase shrink-0 ${
                      PACKING_BADGE_CLASSES[pkg.priority] || PACKING_BADGE_CLASSES.optional
                    }`}
                  >
                    {pkg.priority}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5 leading-snug">{pkg.reason}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
