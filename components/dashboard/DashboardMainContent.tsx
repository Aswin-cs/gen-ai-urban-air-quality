"use client";

import type { Dispatch, RefObject } from "react";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import type { ChatAction, ChatState } from "@/hooks/chatReducer";
import type { useAirQuality } from "@/hooks/useAirQuality";
import type { useDashboardUi } from "@/hooks/useDashboardUi";
import type { usePlan } from "@/hooks/usePlan";
import { getContentLangAttr } from "@/lib/validation";
import DailyPlanTab from "./DailyPlanTab";
import DashboardEmptyState from "./DashboardEmptyState";
import HeroStatusBanner from "./HeroStatusBanner";
import IndoorAirLabTab from "./IndoorAirLabTab";
import PlanningAssistTab from "./PlanningAssistTab";
import RoadmapTab from "./RoadmapTab";
import SwapsImpactTab from "./SwapsImpactTab";

interface DashboardMainContentProps {
  tripSectionRef: RefObject<HTMLElement | null>;
  ui: ReturnType<typeof useDashboardUi>;
  plan: ReturnType<typeof usePlan>;
  aq: ReturnType<typeof useAirQuality>;
  chatState: ChatState;
  chatDispatch: Dispatch<ChatAction>;
  onSubmitTripPlan: (payload: TripPlanPayload, fromChat: boolean) => Promise<void>;
}

export default function DashboardMainContent({
  tripSectionRef,
  ui,
  plan,
  aq,
  chatState,
  chatDispatch,
  onSubmitTripPlan,
}: DashboardMainContentProps) {
  const triggerRecalibrate = () =>
    void plan.handleRecalibratePlan(aq.hourlyTimeline, aq.fetch12HrTimeline);

  if (ui.activeTab === "planning-assist") {
    return (
      <PlanningAssistTab
        tripSectionRef={tripSectionRef}
        userProfile={plan.userProfile}
        savedTripPlans={plan.savedTripPlans}
        openTripPlanId={plan.openTripPlanId}
        activeTripPlan={plan.activeTripPlan}
        showPlanningWizard={chatState.showPlanningWizard}
        isAddingNewTrip={chatState.isAddingNewTrip}
        isGeneratingTripPlan={plan.isGeneratingTripPlan}
        tripPlanError={plan.tripPlanError}
        onAddTripClick={() => {
          chatDispatch({ type: "SET_ADDING_TRIP", adding: true });
          chatDispatch({ type: "SET_SHOW_WIZARD", show: true });
        }}
        onToggleOpenTrip={(item, isOpen) => {
          if (isOpen) {
            plan.setOpenTripPlanId(null);
          } else {
            plan.setOpenTripPlanId(item._id);
            plan.setActiveTripPlan({
              destinations: item.destinations,
              startDate: item.startDate,
              startTime: item.startTime,
              endDate: item.endDate,
            });
          }
        }}
        onDeleteTrip={(id) => void plan.deleteTripPlan(id)}
        onCancelWizard={() => {
          chatDispatch({ type: "SET_SHOW_WIZARD", show: false });
          chatDispatch({ type: "SET_ADDING_TRIP", adding: false });
        }}
        onSubmitPlan={(tripPayload) => void onSubmitTripPlan(tripPayload, false)}
        onProgressSaved={(id, progress) =>
          plan.setSavedTripPlans((prev) => prev.map((p) => (p._id === id ? { ...p, progress } : p)))
        }
        onEditTrip={() => {
          chatDispatch({ type: "SET_ADDING_TRIP", adding: false });
          chatDispatch({ type: "SET_SHOW_WIZARD", show: true });
        }}
        onCloseTripSection={() => {
          plan.setOpenTripPlanId(null);
          plan.setTripPlanError(null);
        }}
        language={plan.language}
      />
    );
  }

  if (!plan.aiPlan) {
    return (
      <DashboardEmptyState
        isLoading={plan.isLoading}
        isRecalibrating={plan.isRecalibrating}
        onRecalibrate={triggerRecalibrate}
      />
    );
  }

  return (
    <>
      {plan.aiPlan.status && (
        <HeroStatusBanner
          status={plan.aiPlan.status}
          doThisNow={plan.aiPlan.do_this_now}
          dataConfidence={plan.aiPlan.data_confidence}
          source={plan.aiPlan.source}
          language={plan.language}
        />
      )}
      <ActiveDashboardTab ui={ui} plan={plan} aq={aq} />
      {plan.aiPlan.safety_note && ui.activeTab !== "daily-plan" && (
        <div
          lang={getContentLangAttr(plan.language)}
          className="p-4 rounded-2xl bg-error-container/40 border border-error/20 flex items-start gap-3 text-xs text-on-surface"
        >
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-error text-xl shrink-0"
          >
            medical_services
          </span>
          <p className="leading-relaxed">{plan.aiPlan.safety_note}</p>
        </div>
      )}
    </>
  );
}

function ActiveDashboardTab({
  ui,
  plan,
  aq,
}: {
  ui: ReturnType<typeof useDashboardUi>;
  plan: ReturnType<typeof usePlan>;
  aq: ReturnType<typeof useAirQuality>;
}) {
  if (!plan.aiPlan) return null;

  switch (ui.activeTab) {
    case "daily-plan":
      return (
        <DailyPlanTab
          aiPlan={plan.aiPlan}
          locationName={plan.userProfile.location}
          hourlyTimeline={aq.hourlyTimeline}
          timelineMetric={aq.timelineMetric}
          onChangeMetric={aq.setTimelineMetric}
          hoveredHourIdx={aq.hoveredHourIdx}
          onHoverHour={aq.setHoveredHourIdx}
          isLoadingTimeline={aq.isLoadingTimeline}
          onNavigateTab={ui.setActiveTab}
          vulnerabilities={plan.userProfile.householdProfile?.vulnerabilities}
          language={plan.language}
        />
      );
    case "roadmap":
      return (
        <RoadmapTab
          aiPlan={plan.aiPlan}
          aiEvalMeta={plan.aiEvalMeta}
          roadmapCompleted={plan.roadmapCompleted}
          onToggleStep={(key, nextDone) => {
            plan.setRoadmapCompleted((prev) => ({ ...prev, [key]: nextDone }));
            plan.setHasUnsavedProgress(true);
            plan.setProgressSaved(false);
          }}
          phaseFilter={ui.roadmapPhaseFilter}
          onChangePhaseFilter={ui.setRoadmapPhaseFilter}
          isSavingProgress={plan.isSavingProgress}
          progressSaved={plan.progressSaved}
          hasUnsavedProgress={plan.hasUnsavedProgress}
          onSaveProgress={() => void plan.handleSaveProgress()}
          language={plan.language}
        />
      );
    case "indoor-air-lab":
      return (
        <IndoorAirLabTab
          aiPlan={plan.aiPlan}
          completedChecklist={plan.completedChecklist}
          onToggleChecklist={(id, nextDone) => {
            plan.setCompletedChecklist((prev) => ({ ...prev, [id]: nextDone }));
            plan.setHasUnsavedProgress(true);
            plan.setProgressSaved(false);
          }}
          isSavingProgress={plan.isSavingProgress}
          progressSaved={plan.progressSaved}
          hasUnsavedProgress={plan.hasUnsavedProgress}
          onSaveProgress={() => void plan.handleSaveProgress()}
          language={plan.language}
        />
      );
    case "sustainable-swaps":
      return (
        <SwapsImpactTab
          aiPlan={plan.aiPlan}
          userProfile={plan.userProfile}
          hourlyTimeline={aq.hourlyTimeline}
          copiedNotice={ui.copiedNotice}
          onCopyCommunityNote={ui.copyCommunityNote}
          language={plan.language}
        />
      );
    default:
      return null;
  }
}
