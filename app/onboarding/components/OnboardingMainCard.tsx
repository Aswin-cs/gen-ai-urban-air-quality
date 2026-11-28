"use client";

import type { Dispatch, KeyboardEvent, RefObject } from "react";
import { ArrowLeft, ArrowRight, Loader2, Lock, Sparkles, Zap } from "lucide-react";
import type { OnboardingAction, OnboardingFormState } from "@/hooks/onboardingReducer";
import type { OsmSearchResult } from "@/lib/airQuality";
import LifestyleStep from "./LifestyleStep";
import LocationStep from "./LocationStep";

interface OnboardingMainCardProps {
  state: OnboardingFormState;
  dispatch: Dispatch<OnboardingAction>;
  searchContainerRef: RefObject<HTMLDivElement | null>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSearchKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onDetectLocation: () => void;
  onSelectOsmPlace: (osm: OsmSearchResult) => void;
  onMapLocationChange: (lat: number, lng: number) => void;
  onRefreshAq: () => void;
  onNextStep: () => void;
  onGeneratePlan: () => void;
}

function StepFooter({
  state,
  onGoStep1,
  onNextStep,
  onGeneratePlan,
}: {
  state: OnboardingFormState;
  onGoStep1: () => void;
  onNextStep: () => void;
  onGeneratePlan: () => void;
}) {
  if (state.currentStep === 1) {
    return (
      <>
        <div className="flex items-center gap-2 text-xs text-on-surface-variant text-center sm:text-left">
          <Lock className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
          <span>Your location is used only to connect nearest ground telemetry.</span>
        </div>
        <button
          type="button"
          onClick={onNextStep}
          disabled={state.isFetchingAirQuality}
          className="w-full sm:w-auto h-12 px-7 rounded-full bg-primary-container hover:bg-primary text-on-primary font-medium text-sm flex items-center justify-center gap-2 shadow-sm hover:shadow-md transition-all active:scale-95 shrink-0 cursor-pointer disabled:opacity-80"
        >
          {state.isFetchingAirQuality ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Fetching Air Quality...</span>
            </>
          ) : (
            <>
              <span>Next: Household Profile</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={onGoStep1}
        className="w-full sm:w-auto h-12 px-6 rounded-full bg-surface-container-lowest hover:bg-surface-container text-on-surface font-medium text-sm flex items-center justify-center gap-2 border border-outline-variant transition-all active:scale-95 cursor-pointer shadow-2xs shrink-0"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Previous</span>
      </button>
      <button
        type="button"
        onClick={onGeneratePlan}
        className="w-full sm:w-auto h-12 px-7 rounded-full bg-primary-container hover:bg-primary text-on-primary font-medium text-sm flex items-center justify-center gap-2.5 shadow-sm hover:shadow-md transition-all active:scale-95 shrink-0 cursor-pointer"
      >
        <span>
          {state.isExistingUser
            ? "Save & Recalibrate Air Plan"
            : "Generate My Personalised Air Plan"}
        </span>
        <Sparkles className="w-4 h-4" aria-hidden="true" />
      </button>
    </>
  );
}

export default function OnboardingMainCard({
  state,
  dispatch,
  searchContainerRef,
  searchInputRef,
  onSearchKeyDown,
  onDetectLocation,
  onSelectOsmPlace,
  onMapLocationChange,
  onRefreshAq,
  onNextStep,
  onGeneratePlan,
}: OnboardingMainCardProps) {
  const goToStep1 = () => {
    dispatch({ type: "SET_STEP", step: 1 });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="w-full max-w-[680px] bg-surface-container-lowest rounded-[28px] border border-outline-variant shadow-[0_4px_24px_rgba(0,0,0,0.04)] overflow-hidden transition-all duration-300">
      <div className="bg-surface-container px-6 sm:px-8 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-medium text-on-primary-fixed">
            {state.currentStep === 1
              ? "Step 1: Calibrate your ground telemetry sensor node"
              : "Step 2: Customize AI guidance for vulnerable family members"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {state.isEditingProfile && (
            <button
              type="button"
              onClick={() => dispatch({ type: "SET_EDITING_PROFILE", editing: false })}
              className="text-xs font-semibold text-on-surface-variant hover:text-on-surface px-2.5 py-1 rounded-full bg-surface-container-lowest border border-outline-variant cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
          <span className="text-xs font-semibold text-primary bg-primary-fixed px-2.5 py-0.5 rounded-full">
            Step {state.currentStep} of 2
          </span>
        </div>
      </div>

      <div className="p-6 md:p-8">
        {state.currentStep === 1 ? (
          <LocationStep
            locationQuery={state.locationQuery}
            coords={state.coords}
            isDropdownOpen={state.isDropdownOpen}
            isDetecting={state.isDetecting}
            isSearchingGeocode={state.isSearchingGeocode}
            osmResults={state.osmResults}
            selectedIndex={state.selectedIndex}
            gpsError={state.gpsError}
            connectedStation={state.connectedStation}
            airQualityData={state.airQualityData}
            searchContainerRef={searchContainerRef}
            searchInputRef={searchInputRef}
            onQueryChange={(val) => {
              dispatch({
                type: "SET_LOCATION_QUERY",
                query: val,
                clearResults: val.trim().length < 2,
              });
              dispatch({ type: "SET_DROPDOWN_OPEN", open: true });
              dispatch({ type: "SET_SELECTED_INDEX", index: -1 });
            }}
            onFocusInput={() => dispatch({ type: "SET_DROPDOWN_OPEN", open: true })}
            onKeyDown={onSearchKeyDown}
            onClearSearch={() => {
              dispatch({ type: "SET_LOCATION_QUERY", query: "", clearResults: true });
              dispatch({ type: "SET_DROPDOWN_OPEN", open: true });
              searchInputRef.current?.focus();
            }}
            onDetectLocation={onDetectLocation}
            onSelectOsmPlace={onSelectOsmPlace}
            onHoverResult={(index) => dispatch({ type: "SET_SELECTED_INDEX", index })}
            onMapLocationChange={onMapLocationChange}
          />
        ) : (
          <LifestyleStep
            state={state}
            dispatch={dispatch}
            onRefreshAq={onRefreshAq}
            onGoToStep1={goToStep1}
          />
        )}
      </div>

      <div className="bg-surface-container border-t border-outline-variant px-6 md:px-8 py-4.5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <StepFooter
          state={state}
          onGoStep1={goToStep1}
          onNextStep={onNextStep}
          onGeneratePlan={onGeneratePlan}
        />
      </div>
    </div>
  );
}
