"use client";

import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Info,
  Loader2,
  Route,
  Save,
  ShieldAlert,
} from "lucide-react";
import TripPackingColumn from "./TripPackingColumn";
import { TripProgressBar, type TripPlanResponse } from "./tripPlanUtils";

interface TripRoadmapPackingProps {
  plan: TripPlanResponse;
  tripPlanId: string | null;
  checkedSteps: Set<string>;
  checkedPacking: Set<string>;
  sortedPackingList: TripPlanResponse["packing_list"];
  completedRoadmapSteps: number;
  totalRoadmapSteps: number;
  completedPackingCount: number;
  isSavingProgress: boolean;
  progressSaved: boolean;
  hasUnsavedChanges: boolean;
  saveError: string | null;
  showAssumptions: boolean;
  onToggleStep: (id: string) => void;
  onTogglePacking: (item: string) => void;
  onSaveProgress: () => void;
  onToggleAssumptions: () => void;
}

function TripRoadmapPhaseBox({
  phase,
  checkedSteps,
  onToggleStep,
}: {
  phase: TripPlanResponse["roadmap"][number];
  checkedSteps: Set<string>;
  onToggleStep: (id: string) => void;
}) {
  const phaseDone = phase.steps.filter((s) => checkedSteps.has(s.id)).length;
  return (
    <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-primary uppercase tracking-wider">
            {phase.phase.replace("_", " ")}
          </span>
          <h4 className="text-sm font-bold text-on-surface">{phase.title}</h4>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-on-surface-variant">{phase.goal}</span>
          <span className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant text-xs font-bold text-primary">
            {phaseDone}/{phase.steps.length}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {phase.steps.map((s) => {
          const done = checkedSteps.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              role="checkbox"
              aria-checked={done}
              onClick={() => onToggleStep(s.id)}
              className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                done
                  ? "bg-secondary-container/40 border-secondary/25 opacity-75"
                  : "bg-surface-container-lowest border-outline-variant hover:border-primary/40"
              }`}
            >
              {done ? (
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
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`text-xs font-semibold ${done ? "line-through text-on-surface-variant" : "text-on-surface"}`}
                  >
                    {s.action}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-primary-fixed/60 text-primary text-xs font-semibold">
                    {s.impact_badge}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-1 leading-snug">{s.why}</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs text-on-surface-variant">
                  <span className="px-2 py-0.5 rounded-md bg-surface-container">{s.when}</span>
                  <span className="px-2 py-0.5 rounded-md bg-surface-container">{s.who}</span>
                  <span className="px-2 py-0.5 rounded-md bg-surface-container capitalize">
                    {s.effort} effort
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-surface-container capitalize">
                    {s.cost} cost
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TripAssumptionsFooter({
  plan,
  showAssumptions,
  onToggleAssumptions,
}: {
  plan: TripPlanResponse;
  showAssumptions: boolean;
  onToggleAssumptions: () => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-3 border-t border-outline-variant">
      <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant text-xs">
        <button
          type="button"
          aria-expanded={showAssumptions}
          aria-controls="trip-assumptions-list"
          onClick={onToggleAssumptions}
          className="w-full flex items-center justify-between gap-2 font-bold text-on-surface cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Info className="w-4 h-4 text-primary" aria-hidden="true" />
            Assumptions &amp; Forecast Notes ({plan.assumptions.length + 1})
          </span>
          {showAssumptions ? (
            <ChevronUp className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
          )}
        </button>
        {showAssumptions && (
          <ul
            id="trip-assumptions-list"
            className="list-disc pl-4 space-y-1.5 text-xs text-on-surface-variant mt-2.5 pt-2 border-t border-outline-variant"
          >
            {plan.assumptions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
            <li>{plan.impact_summary.assumptions_note}</li>
          </ul>
        )}
      </div>

      <div className="p-4 rounded-2xl bg-error-container/45 border border-error/25 text-xs flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong className="text-error block mb-0.5">Medical &amp; Safety Note</strong>
          <p className="text-xs text-on-surface leading-relaxed">{plan.safety_note}</p>
        </div>
      </div>
    </div>
  );
}

function TripRoadmapHeader(props: {
  tripPlanId: string | null;
  completedRoadmapSteps: number;
  totalRoadmapSteps: number;
  isSavingProgress: boolean;
  progressSaved: boolean;
  hasUnsavedChanges: boolean;
  onSaveProgress: () => void;
}) {
  const { isSavingProgress, progressSaved, hasUnsavedChanges } = props;
  const saveBtnClass = progressSaved
    ? "bg-secondary text-on-secondary"
    : hasUnsavedChanges
      ? "bg-primary-container hover:bg-primary text-on-primary"
      : "bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant";

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5 shrink-0">
        <Route className="w-4 h-4 text-primary" aria-hidden="true" />
        3-Phase Action Roadmap
      </h3>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="sm:w-48">
          <TripProgressBar
            done={props.completedRoadmapSteps}
            total={props.totalRoadmapSteps}
            label="Trip action roadmap progress"
            accentClass="bg-primary"
          />
        </div>
        {props.tripPlanId && (
          <button
            type="button"
            onClick={props.onSaveProgress}
            disabled={isSavingProgress}
            className={`h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-2xs ${saveBtnClass}`}
          >
            {isSavingProgress ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : progressSaved ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {isSavingProgress ? "Saving..." : progressSaved ? "Saved!" : "Save Progress"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

export default function TripRoadmapPacking(props: TripRoadmapPackingProps) {
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 flex flex-col gap-3.5">
          <TripRoadmapHeader
            tripPlanId={props.tripPlanId}
            completedRoadmapSteps={props.completedRoadmapSteps}
            totalRoadmapSteps={props.totalRoadmapSteps}
            isSavingProgress={props.isSavingProgress}
            progressSaved={props.progressSaved}
            hasUnsavedChanges={props.hasUnsavedChanges}
            onSaveProgress={props.onSaveProgress}
          />
          <span className="sr-only" aria-live="polite">
            {props.progressSaved ? "Trip progress saved." : ""}
          </span>
          {props.saveError && (
            <p role="alert" className="text-xs text-error font-medium">
              {props.saveError}
            </p>
          )}
          <div className="flex flex-col gap-3.5">
            {props.plan.roadmap.map((phase) => (
              <TripRoadmapPhaseBox
                key={phase.phase}
                phase={phase}
                checkedSteps={props.checkedSteps}
                onToggleStep={props.onToggleStep}
              />
            ))}
          </div>
        </div>

        <TripPackingColumn
          sortedPackingList={props.sortedPackingList}
          checkedPacking={props.checkedPacking}
          completedPackingCount={props.completedPackingCount}
          onTogglePacking={props.onTogglePacking}
        />
      </div>

      <TripAssumptionsFooter
        plan={props.plan}
        showAssumptions={props.showAssumptions}
        onToggleAssumptions={props.onToggleAssumptions}
      />
    </>
  );
}
