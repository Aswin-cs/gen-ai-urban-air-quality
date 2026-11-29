"use client";

import { useRef } from "react";
import Link from "next/link";
import type { Session } from "next-auth";
import { useSession } from "next-auth/react";
import ChatWidget from "@/components/chat/ChatWidget";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import DashboardMainContent from "@/components/dashboard/DashboardMainContent";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import GuestModeBanner from "@/components/dashboard/GuestModeBanner";
import OnboardingLockScreen from "@/components/dashboard/OnboardingLockScreen";
import RecalibratingOverlay from "@/components/dashboard/RecalibratingOverlay";
import GoogleAuthGate from "@/components/GoogleAuthGate";
import LangSync from "@/components/LangSync";
import MaterialLoader from "@/components/MaterialLoader";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import { useAirQuality } from "@/hooks/useAirQuality";
import { useChat } from "@/hooks/useChat";
import { useDashboardUi } from "@/hooks/useDashboardUi";
import { usePlan } from "@/hooks/usePlan";

async function submitTripAndNotifyChat(
  tripPayload: TripPlanPayload,
  fromChat: boolean,
  deps: {
    chat: ReturnType<typeof useChat>;
    plan: ReturnType<typeof usePlan>;
    ui: ReturnType<typeof useDashboardUi>;
    tripSectionRef: React.RefObject<HTMLElement | null>;
  }
) {
  const { chat, plan, ui, tripSectionRef } = deps;
  chat.dispatch({ type: "SET_SHOW_WIZARD", show: false });
  chat.dispatch({ type: "SET_ADDING_TRIP", adding: false });
  ui.setActiveTab("planning-assist");
  setTimeout(
    () => tripSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    100
  );

  const placesLabel = tripPayload.destinations.map((d) => `${d.name} (AQI ${d.usAqi})`).join(", ");
  if (fromChat) {
    chat.dispatch({
      type: "APPEND_MESSAGE",
      message: {
        sender: "user",
        text: `Trip Planning Assist: ${placesLabel} • ${tripPayload.startDate} ${tripPayload.startTime} to ${tripPayload.endDate}`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    });
  }

  const res = await plan.submitTripPlan(tripPayload);
  if (fromChat) {
    chat.dispatch({
      type: "APPEND_MESSAGE",
      message: {
        sender: "ai",
        text: res.ok
          ? `Your dedicated Trip & Outdoor Plan for ${placesLabel} is ready in the Planning Assist section.`
          : `Could not generate Trip & Outdoor Plan: ${res.error}`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        tag: res.ok ? "Planning Assist Ready" : "Planning Assist Error",
      },
    });
  }
}

function DashboardFooter() {
  return (
    <footer className="w-full bg-surface-container-lowest border-t border-outline-variant/30 py-4 px-8 text-on-surface-variant flex flex-wrap items-center justify-between gap-4 text-xs">
      <div className="flex items-center gap-3">
        <span className="font-semibold text-on-surface">VayuPulse</span>
        <span aria-hidden="true">•</span>
        <span>Hyperlocal Environmental Monitoring</span>
      </div>
      <Link href="/onboarding" className="hover:text-primary transition-colors">
        Calibrate Household Profile
      </Link>
    </footer>
  );
}

function DashboardShellBody({
  isGuest,
  tripSectionRef,
  ui,
  plan,
  aq,
  chat,
  onSubmitTrip,
  handleRecalibrate,
}: {
  isGuest: boolean;
  tripSectionRef: React.RefObject<HTMLElement | null>;
  ui: ReturnType<typeof useDashboardUi>;
  plan: ReturnType<typeof usePlan>;
  aq: ReturnType<typeof useAirQuality>;
  chat: ReturnType<typeof useChat>;
  onSubmitTrip: (payload: TripPlanPayload, fromChat?: boolean) => Promise<void>;
  handleRecalibrate: () => void;
}) {
  return (
    <div className="md:pl-[220px]">
      <DashboardHeader
        mobileNavOpen={ui.mobileNavOpen}
        onToggleMobileNav={() => ui.setMobileNavOpen((prev) => !prev)}
        userProfile={plan.userProfile}
        aiPlan={plan.aiPlan}
        language={plan.language}
        onLanguageChange={(nextLang) => {
          plan.setLanguage(nextLang);
          void plan.handleRecalibratePlan(aq.hourlyTimeline, aq.fetch12HrTimeline, nextLang);
        }}
        isRecalibrating={plan.isRecalibrating}
        onRecalibrate={handleRecalibrate}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="w-full pt-[72px] min-h-screen bg-surface-bright focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <div className="max-w-[1280px] w-full mx-auto px-6 py-6 flex flex-col gap-6">
          {isGuest && <GuestModeBanner />}
          <DashboardMainContent
            tripSectionRef={tripSectionRef}
            ui={ui}
            plan={plan}
            aq={aq}
            chatState={chat.state}
            chatDispatch={chat.dispatch}
            onSubmitTripPlan={onSubmitTrip}
          />
        </div>
      </main>
      <DashboardFooter />
    </div>
  );
}

function DashboardShell({
  session,
  tripSectionRef,
  ui,
  plan,
  aq,
  chat,
  onSubmitTrip,
}: {
  session: Session | null;
  tripSectionRef: React.RefObject<HTMLElement | null>;
  ui: ReturnType<typeof useDashboardUi>;
  plan: ReturnType<typeof usePlan>;
  aq: ReturnType<typeof useAirQuality>;
  chat: ReturnType<typeof useChat>;
  onSubmitTrip: (payload: TripPlanPayload, fromChat?: boolean) => Promise<void>;
}) {
  const handleRecalibrate = () =>
    void plan.handleRecalibratePlan(aq.hourlyTimeline, aq.fetch12HrTimeline);

  return (
    <div className="min-h-screen bg-surface-bright text-on-surface antialiased font-sans">
      <LangSync language={plan.language} />
      {ui.mobileNavOpen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close navigation menu"
          onClick={() => ui.setMobileNavOpen(false)}
          className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-40 md:hidden animate-fade-in"
        />
      )}
      <DashboardSidebar
        activeTab={ui.activeTab}
        onSelectTab={ui.setActiveTab}
        mobileNavOpen={ui.mobileNavOpen}
        onCloseMobileNav={() => ui.setMobileNavOpen(false)}
        userMenuOpen={ui.userMenuOpen}
        onToggleUserMenu={() => ui.setUserMenuOpen((prev) => !prev)}
        onCloseUserMenu={() => ui.setUserMenuOpen(false)}
        isRecalibrating={plan.isRecalibrating}
        onRecalibrate={handleRecalibrate}
        userProfile={plan.userProfile}
        session={session}
      />
      <DashboardShellBody
        isGuest={!session?.user}
        tripSectionRef={tripSectionRef}
        ui={ui}
        plan={plan}
        aq={aq}
        chat={chat}
        onSubmitTrip={onSubmitTrip}
        handleRecalibrate={handleRecalibrate}
      />
      <ChatWidget
        state={chat.state}
        dispatch={chat.dispatch}
        userProfile={plan.userProfile}
        aiPlan={plan.aiPlan}
        language={plan.language}
        isGeneratingTripPlan={plan.isGeneratingTripPlan}
        chatFileInputRef={chat.chatFileInputRef}
        chatLauncherRef={chat.chatLauncherRef}
        chatTextareaRef={chat.chatTextareaRef}
        chatChipsRef={chat.chatChipsRef}
        chipsDragStateRef={chat.chipsDragStateRef}
        onFetchPaginatedTrips={(page) => void chat.fetchPaginatedTrips(page)}
        onSelectImage={chat.handleChatImageSelect}
        onSendChat={(e, overrideText, overrideTrip) =>
          void chat.handleSendChat(e, overrideText, overrideTrip)
        }
        onSubmitTripPlanFromChat={(tripPayload) => void onSubmitTrip(tripPayload, true)}
      />
      <RecalibratingOverlay
        isRecalibrating={plan.isRecalibrating}
        isGeneratingTripPlan={plan.isGeneratingTripPlan}
        isPlanningTab={ui.activeTab === "planning-assist"}
        locationName={plan.userProfile.location}
      />
    </div>
  );
}

export default function DashboardPage() {
  const { data: session, status: authStatus } = useSession();
  const tripSectionRef = useRef<HTMLElement>(null);
  const ui = useDashboardUi();
  const plan = usePlan(authStatus);
  const aq = useAirQuality(plan.userProfile.coords, plan.setUserProfile);
  const chat = useChat({
    userProfile: plan.userProfile,
    aiPlan: plan.aiPlan,
    hourlyTimeline: aq.hourlyTimeline,
    activeTripPlan: plan.activeTripPlan,
  });

  if (authStatus === "loading") {
    return (
      <div className="min-h-screen w-full bg-surface-bright flex items-center justify-center p-6">
        <MaterialLoader title="VayuPulse" subtitle="Checking your session..." compact />
      </div>
    );
  }
  if (authStatus === "unauthenticated" || !session?.user) {
    if (plan.isLoading) {
      return (
        <div className="min-h-screen w-full bg-surface-bright flex items-center justify-center p-6">
          <MaterialLoader title="VayuPulse" subtitle="Loading your air plan..." compact />
        </div>
      );
    }
    if (!plan.aiPlan) return <GoogleAuthGate />;
  } else if (plan.needsOnboarding) {
    return <OnboardingLockScreen />;
  }

  return (
    <DashboardShell
      session={session ?? null}
      tripSectionRef={tripSectionRef}
      ui={ui}
      plan={plan}
      aq={aq}
      chat={chat}
      onSubmitTrip={(payload, fromChat = false) =>
        submitTripAndNotifyChat(payload, fromChat, { chat, plan, ui, tripSectionRef })
      }
    />
  );
}
