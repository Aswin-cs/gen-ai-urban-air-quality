"use client";

import type { Dispatch } from "react";
import { CheckCircle2, Clock, Plus, X } from "lucide-react";
import type { OnboardingAction, OnboardingWindows } from "@/hooks/onboardingReducer";
import { OUTDOOR_WINDOW_OPTIONS } from "../constants";

interface OutdoorWindowsSectionProps {
  windows: OnboardingWindows;
  customWindowInput: string;
  dispatch: Dispatch<OnboardingAction>;
}

function CustomWindowChips({
  customList,
  onRemove,
}: {
  customList: string[];
  onRemove: (index: number) => void;
}) {
  if (!customList || customList.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 mt-2.5">
      {customList.map((item, idx) => (
        <span
          key={idx}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-primary text-on-primary-fixed text-xs font-medium shadow-2xs animate-fade-in"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-secondary shrink-0" aria-hidden="true" />
          <span>{item}</span>
          <button
            type="button"
            aria-label={`Remove ${item}`}
            onClick={() => onRemove(idx)}
            title="Remove window"
            className="ml-1 text-on-surface-variant hover:text-error transition-colors p-0.5 rounded hover:bg-surface-container cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </span>
      ))}
    </div>
  );
}

function CustomWindowInputRow({
  customWindowInput,
  dispatch,
}: {
  customWindowInput: string;
  dispatch: Dispatch<OnboardingAction>;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <Clock
          className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id="custom-window-input"
          type="text"
          value={customWindowInput}
          onChange={(e) => dispatch({ type: "SET_CUSTOM_WINDOW_INPUT", value: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              dispatch({ type: "ADD_CUSTOM_WINDOW" });
            }
          }}
          placeholder="e.g. Night Walk (9:00 PM – 10:00 PM), Dog Walk, Afternoon Sports..."
          className="w-full h-10 pl-9 pr-9 rounded-xl bg-surface-container-lowest border border-outline-variant focus:border-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 text-sm text-on-surface placeholder:text-on-surface-variant transition-all"
        />
        {customWindowInput && (
          <button
            type="button"
            aria-label="Clear custom window input"
            onClick={() => dispatch({ type: "SET_CUSTOM_WINDOW_INPUT", value: "" })}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface rounded-full hover:bg-surface-container cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => dispatch({ type: "ADD_CUSTOM_WINDOW" })}
        disabled={!customWindowInput.trim()}
        className="h-10 px-4 rounded-xl bg-primary-container hover:bg-primary disabled:bg-outline-variant disabled:text-on-surface-variant text-on-primary text-sm font-medium flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer disabled:cursor-not-allowed shrink-0"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
        <span>Add</span>
      </button>
    </div>
  );
}

export default function OutdoorWindowsSection({
  windows,
  customWindowInput,
  dispatch,
}: OutdoorWindowsSectionProps) {
  return (
    <div className="bg-surface-container-low rounded-2xl p-4 border border-outline-variant space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-on-surface">
          Typical Household Outdoor Exposure Windows
        </span>
        <span className="text-xs font-medium text-on-surface-variant">Optional timings</span>
      </div>

      <div className="flex flex-col gap-2">
        {OUTDOOR_WINDOW_OPTIONS.map(({ key, label }) => (
          <label
            key={key}
            className="flex items-center gap-2.5 text-xs text-on-surface cursor-pointer py-1"
          >
            <input
              type="checkbox"
              checked={windows[key]}
              onChange={(e) =>
                dispatch({
                  type: "SET_WINDOWS",
                  windows: { ...windows, [key]: e.target.checked },
                })
              }
              className="w-4 h-4 rounded accent-primary border-outline-variant"
            />
            <span>{label}</span>
          </label>
        ))}
      </div>

      <div className="pt-2.5 border-t border-outline-variant/70">
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="custom-window-input"
            className="block text-xs font-semibold text-on-surface-variant"
          >
            Add Custom Outdoor Routine or Window:
          </label>
          <span className="text-xs text-on-surface-variant">Press Enter or Add</span>
        </div>
        <CustomWindowInputRow customWindowInput={customWindowInput} dispatch={dispatch} />
        <CustomWindowChips
          customList={windows.customList}
          onRemove={(index) => dispatch({ type: "REMOVE_CUSTOM_WINDOW", index })}
        />
      </div>
    </div>
  );
}
