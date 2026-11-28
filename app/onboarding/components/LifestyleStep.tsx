"use client";

import type { Dispatch } from "react";
import type { OnboardingAction, OnboardingFormState } from "@/hooks/onboardingReducer";
import AreaTelemetryCard from "./AreaTelemetryCard";
import CommuteSection from "./CommuteSection";
import IndoorSetupSection from "./IndoorSetupSection";
import OutdoorWindowsSection from "./OutdoorWindowsSection";
import VulnerabilitySection from "./VulnerabilitySection";

interface LifestyleStepProps {
  state: OnboardingFormState;
  dispatch: Dispatch<OnboardingAction>;
  onRefreshAq: () => void;
  onGoToStep1: () => void;
}

export default function LifestyleStep({
  state,
  dispatch,
  onRefreshAq,
  onGoToStep1,
}: LifestyleStepProps) {
  return (
    <section className="space-y-6 animate-fade-in-up">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="w-6 h-6 rounded-full bg-primary-container text-on-primary text-xs font-bold flex items-center justify-center"
          >
            2
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-on-surface tracking-tight">
            Who are we protecting and planning for?
          </h1>
        </div>
        <p className="text-sm text-on-surface-variant pl-8 leading-relaxed">
          Two households in the same city need vastly different advice. Select all that apply to
          tailor your AI recommendations.
        </p>
      </div>

      <AreaTelemetryCard
        locationQuery={state.locationQuery}
        coords={state.coords}
        aqSource={state.aqSource}
        airQualityData={state.airQualityData}
        isFetchingAirQuality={state.isFetchingAirQuality}
        onRefreshAq={onRefreshAq}
        onGoToStep1={onGoToStep1}
      />

      <VulnerabilitySection
        vulnerabilities={state.vulnerabilities}
        onToggle={(key) => dispatch({ type: "TOGGLE_VULNERABILITY", key })}
      />

      <CommuteSection
        commute={state.commute}
        onSelect={(commute) => dispatch({ type: "SET_COMMUTE", commute })}
      />

      <IndoorSetupSection
        indoorSetup={state.indoorSetup}
        onSelect={(setup) => dispatch({ type: "SET_INDOOR_SETUP", setup })}
      />

      <OutdoorWindowsSection
        windows={state.windows}
        customWindowInput={state.customWindowInput}
        dispatch={dispatch}
      />
    </section>
  );
}
