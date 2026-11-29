"use client";

import TripDestinationStep from "@/components/trip/TripDestinationStep";
import TripScheduleStep from "@/components/trip/TripScheduleStep";
import { useTripWizardState } from "@/hooks/useTripWizardState";
import { formatOsmPlaceShortName, type AqiScale, type OsmSearchResult } from "@/lib/airQuality";

export interface TripDestination {
  id: string;
  name: string;
  fullName: string;
  lat: number;
  lng: number;
  loadingAq: boolean;
  usAqi?: number;
  scale?: AqiScale;
  pm25?: number;
  pm10?: number;
  no2?: number;
  ozone?: number;
  categoryLabel?: string;
}

export interface TripPlanPayload {
  destinations: Array<{
    name: string;
    fullName: string;
    lat: number;
    lng: number;
    usAqi: number;
    pm25: number;
    pm10: number;
    no2: number;
    ozone: number;
    categoryLabel: string;
  }>;
  startDate: string;
  startTime: string;
  endDate: string;
}

interface PlanningAssistWizardProps {
  defaultLat?: number;
  defaultLng?: number;
  defaultLocationName?: string;
  initialPlan?: TripPlanPayload | null;
  compact?: boolean;
  onCancel?: () => void;
  onSubmitPlan: (payload: TripPlanPayload) => void;
}

function WizardStepBody({
  wizard,
  onSelectOsmResult,
}: {
  wizard: ReturnType<typeof useTripWizardState>;
  onSelectOsmResult: (item: OsmSearchResult) => void;
}) {
  if (wizard.step === 2) {
    return (
      <TripScheduleStep
        destinations={wizard.destinations}
        todayStr={wizard.todayStr}
        startDate={wizard.startDate}
        startTime={wizard.startTime}
        endDate={wizard.endDate}
        onStartDateChange={(val) => {
          wizard.setStartDate(val);
          if (wizard.endDate && val > wizard.endDate) wizard.setEndDate(val);
        }}
        onStartTimeChange={wizard.setStartTime}
        onEndDateChange={wizard.setEndDate}
        onBackStep={() => wizard.setStep(1)}
        onConfirmPlan={wizard.handleConfirmPlan}
      />
    );
  }
  return (
    <TripDestinationStep
      searchContainerRef={wizard.searchContainerRef}
      searchQuery={wizard.searchQuery}
      osmResults={wizard.osmResults}
      isSearching={wizard.isSearching}
      isDropdownOpen={wizard.isDropdownOpen}
      mapCenter={wizard.mapCenter}
      hasCustomPin={wizard.hasCustomPin}
      destinations={wizard.destinations}
      canProceedStep1={wizard.canProceedStep1}
      onSearchQueryChange={(val) => {
        wizard.setSearchQuery(val);
        if (val.trim().length < 2) {
          wizard.setOsmResults([]);
          wizard.setIsSearching(false);
        }
        wizard.setIsDropdownOpen(true);
      }}
      onClearSearch={() => {
        wizard.setSearchQuery("");
        wizard.setOsmResults([]);
      }}
      onSetDropdownOpen={wizard.setIsDropdownOpen}
      onSelectOsmResult={onSelectOsmResult}
      onMapLocationChange={(lat, lng) => void wizard.handleMapLocationChange(lat, lng)}
      onAddPinnedPlace={() =>
        wizard.addDestination(
          wizard.mapCenter.label,
          wizard.mapCenter.label,
          wizard.mapCenter.lat,
          wizard.mapCenter.lng
        )
      }
      onCenterMap={(lat, lng, label) => wizard.setMapCenter({ lat, lng, label })}
      onRemoveDestination={(id) =>
        wizard.setDestinations((prev) => prev.filter((d) => d.id !== id))
      }
      onNextStep={() => wizard.setStep(2)}
    />
  );
}

export default function PlanningAssistWizard({
  defaultLat = 28.6139,
  defaultLng = 77.209,
  defaultLocationName = "New Delhi, India",
  initialPlan,
  compact = true,
  onCancel,
  onSubmitPlan,
}: PlanningAssistWizardProps) {
  const wizard = useTripWizardState({
    defaultLat,
    defaultLng,
    defaultLocationName,
    initialPlan,
    onSubmitPlan,
  });

  const handleSelectOsmResult = (item: OsmSearchResult) => {
    wizard.addDestination(
      formatOsmPlaceShortName(item),
      item.display_name,
      parseFloat(item.lat),
      parseFloat(item.lon)
    );
  };

  return (
    <div
      className={`bg-surface-container-low flex flex-col gap-3 ${
        compact
          ? "p-4 flex-1 overflow-y-auto"
          : "rounded-3xl border border-outline-variant p-5 md:p-6 shadow-xs"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary text-xs font-bold flex items-center justify-center">
            {wizard.step}
          </span>
          <div>
            <p className="text-xs font-semibold text-on-surface leading-tight">
              {wizard.step === 1
                ? "Where is your destination?"
                : "Trip Start Date, Time & End Date"}
            </p>
            <p className="text-xs text-on-surface-variant">
              {wizard.step === 1
                ? `Search or pin up to 3 places (${wizard.destinations.length}/3 added)`
                : "Select your start date, start time, and end date"}
            </p>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-medium text-on-surface-variant hover:text-on-surface px-2 py-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
          >
            Close
          </button>
        )}
      </div>

      <WizardStepBody wizard={wizard} onSelectOsmResult={handleSelectOsmResult} />
    </div>
  );
}
