"use client";

import type { Dispatch, RefObject } from "react";
import PlanningAssistWizard, { type TripPlanPayload } from "@/components/PlanningAssistWizard";
import type { ChatAction, ChatState } from "@/hooks/chatReducer";
import { DEFAULT_COORDS } from "@/lib/constants";
import type { UserProfileState } from "@/types/airPlan";

interface ChatPlanningModalProps {
  state: ChatState;
  dispatch: Dispatch<ChatAction>;
  userProfile: UserProfileState;
  planningDialogRef: RefObject<HTMLDivElement | null>;
  onSubmitTripPlanFromChat: (plan: TripPlanPayload) => void;
}

export default function ChatPlanningModal({
  state,
  dispatch,
  userProfile,
  planningDialogRef,
  onSubmitTripPlanFromChat,
}: ChatPlanningModalProps) {
  if (!state.planningAssistMode || !state.showPlanningWizard) return null;

  return (
    <div
      ref={planningDialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="planning-assist-title"
      className="absolute inset-0 z-20 bg-surface-container-low flex flex-col overflow-hidden animate-fade-in"
    >
      <div className="px-5 py-3.5 bg-surface-container-low border-b border-outline-variant flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-2xl bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-xl">calendar_month</span>
          </div>
          <div className="flex flex-col min-w-0">
            <span
              id="planning-assist-title"
              className="text-sm font-bold text-on-surface truncate font-headline"
            >
              Planning Assist Mode
            </span>
            <span className="text-xs text-on-surface-variant truncate">
              Pin destinations &amp; dates for your trip plan
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => dispatch({ type: "TOGGLE_EXPANDED" })}
            aria-label={state.chatExpanded ? "Collapse planning view" : "Expand planning view"}
            aria-pressed={state.chatExpanded}
            title={state.chatExpanded ? "Collapse view" : "Expand view"}
            className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-lg">
              {state.chatExpanded ? "close_fullscreen" : "open_in_full"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "SET_SHOW_WIZARD", show: false })}
            aria-label="Back to chat"
            title="Back to Chat"
            className="w-8 h-8 rounded-full bg-surface-container-lowest hover:bg-surface-container-high border border-outline-variant text-on-surface flex items-center justify-center cursor-pointer transition-colors"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-lg">
              arrow_back
            </span>
          </button>
        </div>
      </div>
      <PlanningAssistWizard
        defaultLat={userProfile.coords?.lat ?? DEFAULT_COORDS.lat}
        defaultLng={userProfile.coords?.lng ?? DEFAULT_COORDS.lng}
        defaultLocationName={userProfile.location || DEFAULT_COORDS.label}
        initialPlan={null}
        onCancel={() => dispatch({ type: "SET_SHOW_WIZARD", show: false })}
        onSubmitPlan={(plan) => {
          dispatch({ type: "SET_SHOW_WIZARD", show: false });
          onSubmitTripPlanFromChat(plan);
        }}
      />
    </div>
  );
}
