"use client";

import type { RefObject } from "react";
import PlanningAssistWizard, { type TripPlanPayload } from "@/components/PlanningAssistWizard";
import TripPlanSection from "@/components/TripPlanSection";
import type { SavedTripPlanRecord } from "@/lib/api";
import { DEFAULT_COORDS } from "@/lib/constants";
import type { SupportedLanguage } from "@/lib/validation";
import type { UserProfileState } from "@/types/airPlan";

interface PlanningAssistTabProps {
  tripSectionRef: RefObject<HTMLElement | null>;
  userProfile: UserProfileState;
  savedTripPlans: SavedTripPlanRecord[];
  openTripPlanId: string | null;
  activeTripPlan: TripPlanPayload | null;
  showPlanningWizard: boolean;
  isAddingNewTrip: boolean;
  isGeneratingTripPlan: boolean;
  tripPlanError: string | null;
  onAddTripClick: () => void;
  onToggleOpenTrip: (item: SavedTripPlanRecord, isOpen: boolean) => void;
  onDeleteTrip: (id: string) => void;
  onCancelWizard: () => void;
  onSubmitPlan: (plan: TripPlanPayload) => void;
  onProgressSaved: (
    id: string,
    progress: { roadmapSteps: string[]; packingItems: string[] }
  ) => void;
  onEditTrip: () => void;
  onCloseTripSection: () => void;
  language?: SupportedLanguage;
}

function SavedTripsList({
  savedTripPlans,
  openTripPlanId,
  onToggleOpenTrip,
  onDeleteTrip,
}: {
  savedTripPlans: SavedTripPlanRecord[];
  openTripPlanId: string | null;
  onToggleOpenTrip: (item: SavedTripPlanRecord, isOpen: boolean) => void;
  onDeleteTrip: (id: string) => void;
}) {
  if (savedTripPlans.length === 0) return null;

  return (
    <div
      role="list"
      aria-label="Saved trip plans"
      className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-outline-variant/80"
    >
      {savedTripPlans.map((item) => {
        const isOpen = item._id === openTripPlanId;
        const title =
          item.plan?.trip_summary?.title || item.destinations.map((d) => d.name).join(" → ");
        const risk = item.plan?.trip_summary?.overall_risk || "plan";
        return (
          <div
            key={item._id}
            role="listitem"
            className={`inline-flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-2xl border transition-all ${
              isOpen
                ? "bg-primary-fixed/50 border-primary shadow-2xs"
                : "bg-surface-container-low border-outline-variant hover:border-primary/50"
            }`}
          >
            <button
              type="button"
              aria-pressed={isOpen}
              onClick={() => onToggleOpenTrip(item, isOpen)}
              className="flex items-center gap-2 text-left cursor-pointer"
              title={isOpen ? "Close plan window" : "Open this trip plan"}
            >
              <span className="text-xs font-bold text-on-surface max-w-[200px] truncate">
                {title}
              </span>
              <span className="text-xs text-on-surface-variant hidden sm:inline">
                {item.startDate} → {item.endDate}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant text-xs font-bold uppercase text-on-surface-variant">
                {risk}
              </span>
              <span
                className={`text-xs font-semibold ${
                  isOpen ? "text-primary" : "text-on-surface-variant"
                }`}
              >
                {isOpen ? "• Open" : "• View"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteTrip(item._id)}
              aria-label={`Delete ${title}`}
              className="w-6 h-6 rounded-full hover:bg-error-container text-on-surface-variant hover:text-error flex items-center justify-center cursor-pointer transition-colors"
              title="Delete this trip plan"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-base">
                delete
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function PlanningWizardPanel(props: PlanningAssistTabProps) {
  const {
    userProfile,
    savedTripPlans,
    showPlanningWizard,
    isAddingNewTrip,
    activeTripPlan,
    onCancelWizard,
    onSubmitPlan,
  } = props;
  if (savedTripPlans.length > 0 && !showPlanningWizard) return null;
  const coords = userProfile.coords;
  return (
    <PlanningAssistWizard
      defaultLat={coords?.lat ?? DEFAULT_COORDS.lat}
      defaultLng={coords?.lng ?? DEFAULT_COORDS.lng}
      defaultLocationName={userProfile.location || DEFAULT_COORDS.label}
      initialPlan={isAddingNewTrip ? null : activeTripPlan}
      compact={false}
      onCancel={savedTripPlans.length > 0 ? onCancelWizard : undefined}
      onSubmitPlan={onSubmitPlan}
    />
  );
}

function PlanningResultPanel({
  savedTripPlans,
  openTripPlanId,
  isGeneratingTripPlan,
  tripPlanError,
  language,
  onProgressSaved,
  onEditTrip,
  onCloseTripSection,
  onDeleteTrip,
}: Pick<
  PlanningAssistTabProps,
  | "savedTripPlans"
  | "openTripPlanId"
  | "isGeneratingTripPlan"
  | "tripPlanError"
  | "language"
  | "onProgressSaved"
  | "onEditTrip"
  | "onCloseTripSection"
  | "onDeleteTrip"
>) {
  const openTrip = savedTripPlans.find((t) => t._id === openTripPlanId);
  if (!isGeneratingTripPlan && !openTrip && !tripPlanError) return null;
  const openId = openTrip ? openTrip._id : null;
  return (
    <TripPlanSection
      key={openId ?? "trip-section"}
      tripPlanId={openId}
      plan={openTrip ? openTrip.plan : null}
      initialProgress={openTrip?.progress ?? null}
      isLoading={isGeneratingTripPlan}
      error={tripPlanError}
      language={language}
      onProgressSaved={onProgressSaved}
      onEditTrip={onEditTrip}
      onClose={onCloseTripSection}
      onDelete={() => {
        if (openId) onDeleteTrip(openId);
      }}
    />
  );
}

export default function PlanningAssistTab(props: PlanningAssistTabProps) {
  const {
    tripSectionRef,
    savedTripPlans,
    openTripPlanId,
    onAddTripClick,
    onToggleOpenTrip,
    onDeleteTrip,
  } = props;

  return (
    <section ref={tripSectionRef} className="flex flex-col gap-6 w-full animate-fade-in">
      <div className="rounded-3xl bg-surface-container-lowest border border-outline-variant p-5 flex flex-col gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1
              tabIndex={-1}
              className="text-lg font-bold text-on-surface font-headline flex items-center gap-2"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-primary text-2xl">
                travel_explore
              </span>
              Trip &amp; Outdoor Planning Assist
            </h1>
            <p className="text-xs text-on-surface-variant">
              Create and manage multiple exposure-aware trip plans ({savedTripPlans.length} saved)
            </p>
          </div>
          <button
            type="button"
            onClick={onAddTripClick}
            className="px-4 py-2.5 rounded-full bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-lg">
              add
            </span>
            Add Trip Plan
          </button>
        </div>

        <SavedTripsList
          savedTripPlans={savedTripPlans}
          openTripPlanId={openTripPlanId}
          onToggleOpenTrip={onToggleOpenTrip}
          onDeleteTrip={onDeleteTrip}
        />
      </div>

      <PlanningWizardPanel {...props} />
      <PlanningResultPanel {...props} />
    </section>
  );
}
