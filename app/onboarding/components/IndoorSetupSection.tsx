"use client";

import type { IndoorSetupKey } from "@/hooks/onboardingReducer";
import { INDOOR_SETUP_OPTIONS } from "../constants";

interface IndoorSetupSectionProps {
  indoorSetup: IndoorSetupKey;
  onSelect: (setup: IndoorSetupKey) => void;
}

export default function IndoorSetupSection({ indoorSetup, onSelect }: IndoorSetupSectionProps) {
  return (
    <div className="space-y-2">
      <span className="text-sm font-semibold text-on-surface">Indoor Air Setup</span>
      <div
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        role="radiogroup"
        aria-label="Indoor Air Setup"
      >
        {INDOOR_SETUP_OPTIONS.map(({ key, title, description, icon: Icon }) => {
          const selected = indoorSetup === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onSelect(key)}
              className={`text-left cursor-pointer p-4 rounded-2xl border-2 flex items-start gap-3.5 transition-all ${
                selected
                  ? "bg-primary-fixed border-primary shadow-xs"
                  : "bg-surface-container border-transparent hover:border-outline-variant"
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-surface-container-lowest text-primary flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-sm font-bold ${
                      key === "purifier" ? "text-on-primary-fixed" : "text-on-surface"
                    }`}
                  >
                    {title}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-4 h-4 rounded-full bg-surface-container-lowest ${
                      selected ? "border-4 border-primary" : "border border-outline-variant"
                    }`}
                  />
                </div>
                <p className="text-xs text-on-surface-variant mt-1 leading-snug">{description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
