"use client";

import type { Dispatch, FormEvent, MutableRefObject, RefObject } from "react";
import type { TripPlanPayload } from "@/components/PlanningAssistWizard";
import type { ChatAction, ChatState } from "@/hooks/chatReducer";
import { useChatChipsScroll, type ChipsDragState } from "@/hooks/useChatKeyboard";

const STANDARD_CHIPS = [
  { label: "Kids outdoor play?", query: "Can kids play outside now?", icon: "child_care" },
  { label: "Open windows?", query: "Safe window to open windows?", icon: "window" },
  { label: "N95 mask needed?", query: "Do I need an N95 mask today?", icon: "masks" },
  {
    label: "Purifier tonight?",
    query: "Is air purifier needed tonight?",
    icon: "air_purifier_gen",
  },
  { label: "Safe to jog?", query: "Is it safe to jog outdoors?", icon: "directions_run" },
];

const PLANNING_CHIPS = [
  {
    label: "Plan my day",
    query: "Plan my entire day around today's 12-hour air quality forecast.",
    icon: "today",
  },
  {
    label: "Kids play schedule",
    query: "When and how long should I schedule kids outdoor play today?",
    icon: "child_care",
  },
  {
    label: "Errands & commute",
    query: "Help me schedule my errands and commute to minimize AQI exposure.",
    icon: "commute",
  },
  {
    label: "Windows & purifier",
    query: "Plan my room ventilation and purifier schedule for the next 12 hours.",
    icon: "window",
  },
];

interface ChatSuggestionChipsProps {
  state: ChatState;
  dispatch: Dispatch<ChatAction>;
  chatChipsRef: RefObject<HTMLDivElement | null>;
  chipsDragStateRef: MutableRefObject<ChipsDragState>;
  onFetchPaginatedTrips: (page?: number) => void;
  onSendChat: (
    e?: FormEvent,
    overrideText?: string,
    overrideTripPlan?: TripPlanPayload | null
  ) => void;
}

export default function ChatSuggestionChips({
  state,
  dispatch,
  chatChipsRef,
  chipsDragStateRef,
  onFetchPaginatedTrips,
  onSendChat,
}: ChatSuggestionChipsProps) {
  const scrollHandlers = useChatChipsScroll(chatChipsRef, chipsDragStateRef);
  const chips = state.planningAssistMode ? PLANNING_CHIPS : STANDARD_CHIPS;

  const handleTogglePlanning = () => {
    if (!state.planningAssistMode || !state.showPlanningWizard) {
      dispatch({
        type: "SET_PLANNING_MODE",
        enabled: true,
        showWizard: true,
        addingTrip: true,
      });
    } else {
      dispatch({ type: "SET_PLANNING_MODE", enabled: false, showWizard: false });
    }
  };

  return (
    <div
      ref={chatChipsRef}
      role="toolbar"
      aria-label="Quick chat suggestions"
      tabIndex={0}
      {...scrollHandlers}
      className="px-4 py-2.5 bg-surface-container-low/70 border-b border-outline-variant flex items-center gap-2 overflow-x-auto select-none scrollbar-none cursor-grab active:cursor-grabbing"
    >
      <button
        type="button"
        onClick={handleTogglePlanning}
        className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 border ${
          state.planningAssistMode
            ? "bg-primary-container text-on-primary border-primary shadow-xs"
            : "bg-primary-fixed/70 hover:bg-primary-fixed text-on-primary-fixed-variant border-primary/30"
        }`}
        title="Toggle Trip & Outdoor Planning Assist"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-sm">
          calendar_month
        </span>
        <span>Planning Assist</span>
      </button>

      <button
        type="button"
        onClick={() => {
          const next = !state.showSavedTripsPicker;
          dispatch({ type: "SET_SAVED_TRIPS_PICKER_OPEN", open: next });
          if (next) onFetchPaginatedTrips(1);
        }}
        className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 border ${
          state.showSavedTripsPicker || state.selectedChatTrip
            ? "bg-primary-container text-on-primary border-primary shadow-xs"
            : "bg-surface-container-lowest hover:bg-primary-fixed/40 text-primary border-primary/30"
        }`}
        title="Pick a saved trip plan from DB to ask about it"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-sm">
          luggage
        </span>
        <span>Saved Trips</span>
      </button>

      {state.planningAssistMode && (
        <button
          type="button"
          onClick={() => {
            dispatch({ type: "SET_ADDING_TRIP", adding: true });
            dispatch({ type: "SET_SHOW_WIZARD", show: !state.showPlanningWizard });
          }}
          className="shrink-0 px-3 py-1.5 rounded-xl bg-surface-container-lowest hover:bg-primary-fixed/40 text-primary border border-primary/30 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-sm">
            map
          </span>
          <span>{state.showPlanningWizard ? "Hide Setup" : "Trip Setup"}</span>
        </button>
      )}

      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          onClick={() => onSendChat(undefined, chip.query)}
          className="shrink-0 px-3 py-1.5 rounded-xl bg-surface-container-lowest hover:bg-primary-fixed/40 text-on-surface hover:text-primary border border-outline-variant hover:border-primary/40 text-xs font-medium flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-sm text-primary">
            {chip.icon}
          </span>
          <span>{chip.label}</span>
        </button>
      ))}
    </div>
  );
}
