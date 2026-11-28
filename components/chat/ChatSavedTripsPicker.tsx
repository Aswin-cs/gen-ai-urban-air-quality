"use client";

import type { Dispatch } from "react";
import { MaterialCircularProgress } from "@/components/MaterialLoader";
import type { ChatAction, ChatState } from "@/hooks/chatReducer";

interface ChatSavedTripsPickerProps {
  state: ChatState;
  dispatch: Dispatch<ChatAction>;
  onFetchPaginatedTrips: (page?: number) => void;
}

export default function ChatSavedTripsPicker({
  state,
  dispatch,
  onFetchPaginatedTrips,
}: ChatSavedTripsPickerProps) {
  if (!state.showSavedTripsPicker) return null;

  return (
    <div className="bg-surface-container-low border-b border-outline-variant p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-on-surface">
          Select a Saved Trip Plan ({state.tripPickerTotal})
        </span>
        <button
          type="button"
          onClick={() => dispatch({ type: "SET_SAVED_TRIPS_PICKER_OPEN", open: false })}
          className="text-xs text-on-surface-variant hover:text-on-surface cursor-pointer"
        >
          Close
        </button>
      </div>
      {state.isLoadingTripPicker ? (
        <div className="py-4 flex items-center justify-center gap-2 text-xs text-on-surface-variant">
          <MaterialCircularProgress size={16} strokeWidth={5} />
          <span>Loading saved trip plans...</span>
        </div>
      ) : state.paginatedTrips.length === 0 ? (
        <p className="text-xs text-on-surface-variant py-2">
          No saved trip plans found in database. Create one in Planning Assist first.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {state.paginatedTrips.map((tp) => {
            const title =
              tp.plan?.trip_summary?.title || tp.destinations.map((d) => d.name).join(" → ");
            const places = tp.destinations.map((d) => d.name).join(", ");
            const dates = `${tp.startDate} ${tp.startTime} → ${tp.endDate}`;
            const isSelected = state.selectedChatTrip?._id === tp._id;
            return (
              <button
                key={tp._id}
                type="button"
                onClick={() =>
                  dispatch({
                    type: "SELECT_CHAT_TRIP",
                    trip: { _id: tp._id, title, places, dates },
                  })
                }
                className={`w-full text-left px-3 py-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? "bg-primary-fixed/40 border-primary"
                    : "bg-surface-container-lowest hover:bg-primary-fixed/25 border-outline-variant"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-on-surface truncate">{title}</p>
                  <p className="text-xs text-on-surface-variant truncate">
                    {places} • {dates}
                  </p>
                </div>
                <span className="text-xs font-semibold text-primary shrink-0">
                  {isSelected ? "Selected" : "Ask"}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {state.tripPickerTotalPages > 1 && (
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={state.tripPickerPage <= 1 || state.isLoadingTripPicker}
            onClick={() => onFetchPaginatedTrips(state.tripPickerPage - 1)}
            className="px-2.5 py-1 rounded-full bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Prev
          </button>
          <span className="text-xs text-on-surface-variant">
            Page {state.tripPickerPage} of {state.tripPickerTotalPages}
          </span>
          <button
            type="button"
            disabled={
              state.tripPickerPage >= state.tripPickerTotalPages || state.isLoadingTripPicker
            }
            onClick={() => onFetchPaginatedTrips(state.tripPickerPage + 1)}
            className="px-2.5 py-1 rounded-full bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
