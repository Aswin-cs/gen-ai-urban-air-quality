"use client";

import type { Dispatch, KeyboardEvent } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";
import GoogleAuthGate from "@/components/GoogleAuthGate";
import MaterialLoader from "@/components/MaterialLoader";
import type { OnboardingAction, OnboardingFormState } from "@/hooks/onboardingReducer";
import { useOnboardingForm } from "@/hooks/useOnboardingForm";
import type { OsmSearchResult } from "@/lib/airQuality";
import OnboardingHeader from "./components/OnboardingHeader";
import OnboardingMainCard from "./components/OnboardingMainCard";
import OnboardingProfileActive from "./components/OnboardingProfileActive";
import OnboardingSubmitting from "./components/OnboardingSubmitting";

function handleAutocompleteKeyDown(
  e: KeyboardEvent<HTMLInputElement>,
  state: OnboardingFormState,
  dispatch: Dispatch<OnboardingAction>,
  onSelect: (osm: OsmSearchResult) => void
) {
  const count = state.osmResults.length;
  if (e.key === "Escape") {
    dispatch({ type: "SET_DROPDOWN_OPEN", open: false });
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    dispatch({ type: "SET_DROPDOWN_OPEN", open: true });
    dispatch({
      type: "SET_SELECTED_INDEX",
      index: state.selectedIndex < count - 1 ? state.selectedIndex + 1 : 0,
    });
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    dispatch({ type: "SET_DROPDOWN_OPEN", open: true });
    dispatch({
      type: "SET_SELECTED_INDEX",
      index: state.selectedIndex > 0 ? state.selectedIndex - 1 : count - 1,
    });
  } else if (e.key === "Enter") {
    e.preventDefault();
    const target = state.osmResults[state.selectedIndex] ?? state.osmResults[0];
    if (target) onSelect(target);
  }
}

function OnboardingStatusLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="w-full max-w-[680px] bg-surface-container-lowest rounded-[28px] border border-outline-variant shadow-[0_4px_24px_rgba(0,0,0,0.04)] p-12 text-center flex flex-col items-center justify-center min-h-[340px] animate-pulse"
    >
      <Loader2 className="w-8 h-8 text-primary animate-spin mb-3" aria-hidden="true" />
      <p className="text-sm text-on-surface-variant font-medium">Checking profile status...</p>
    </div>
  );
}

function OnboardingContentView({
  authStatus,
  userEmail,
  form,
}: {
  authStatus: string;
  userEmail: string | null | undefined;
  form: ReturnType<typeof useOnboardingForm>;
}) {
  const { state, dispatch } = form;
  if (authStatus === "authenticated" && state.isCheckingUserStatus) {
    return <OnboardingStatusLoading />;
  }
  if (state.isExistingUser && !state.isEditingProfile) {
    return (
      <OnboardingProfileActive
        email={userEmail}
        locationQuery={state.locationQuery}
        vulnerabilities={state.vulnerabilities}
        commute={state.commute}
        onEdit={() => dispatch({ type: "SET_EDITING_PROFILE", editing: true, step: 1 })}
      />
    );
  }
  if (state.isSubmitting) {
    return (
      <OnboardingSubmitting
        locationQuery={state.locationQuery}
        airQualityData={state.airQualityData}
        vulnerabilities={state.vulnerabilities}
        indoorSetup={state.indoorSetup}
        isOnboardingSaved={state.isOnboardingSaved}
        onCancel={() => dispatch({ type: "SET_SUBMITTING", submitting: false })}
      />
    );
  }
  return (
    <OnboardingMainCard
      state={state}
      dispatch={dispatch}
      searchContainerRef={form.searchContainerRef}
      searchInputRef={form.searchInputRef}
      onSearchKeyDown={(e) =>
        handleAutocompleteKeyDown(e, state, dispatch, form.handleSelectOsmPlace)
      }
      onDetectLocation={form.handleDetectLocation}
      onSelectOsmPlace={form.handleSelectOsmPlace}
      onMapLocationChange={(lat, lng) => void form.handleMapLocationChange(lat, lng)}
      onRefreshAq={() => void form.fetchOpenMeteoAirQuality(state.coords.lat, state.coords.lng)}
      onNextStep={() => void form.handleNextStep()}
      onGeneratePlan={() => void form.handleGeneratePlan()}
    />
  );
}

export default function OnboardingPage() {
  const { data: session, status: authStatus } = useSession();
  const form = useOnboardingForm({ userEmail: session?.user?.email, authStatus });

  if (authStatus === "loading") {
    return (
      <div className="min-h-screen w-full bg-surface-bright flex items-center justify-center p-6">
        <MaterialLoader title="VayuPulse" subtitle="Checking your session..." compact />
      </div>
    );
  }
  if (authStatus === "unauthenticated" || !session?.user) return <GoogleAuthGate />;

  return (
    <div className="bg-surface-container-low text-on-surface font-sans antialiased min-h-screen flex flex-col justify-between selection:bg-primary-fixed selection:text-on-primary-fixed">
      <OnboardingHeader
        isSubmitting={form.state.isSubmitting}
        currentStep={form.state.currentStep}
        session={session}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-[1440px] mx-auto px-4 py-8 md:py-12 flex justify-center items-start focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <OnboardingContentView authStatus={authStatus} userEmail={session.user.email} form={form} />
      </main>

      <footer className="py-4 border-t border-outline-variant bg-surface-container-low text-center text-xs text-on-surface-variant">
        <div className="max-w-[1440px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-on-surface">VayuPulse</span>
            <span aria-hidden="true">•</span>
            <span>Data verified against CPCB &amp; OpenAQ Ground Truth Nodes</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Powered by Gemini AI</span>
            <span aria-hidden="true">•</span>
            <Link href="/" className="hover:text-primary transition-colors">
              Privacy Policy
            </Link>
            <Link href="/" className="hover:text-primary transition-colors">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
