"use client";

import { Check } from "lucide-react";
import type { CommuteKey } from "@/hooks/onboardingReducer";
import { COMMUTE_OPTIONS } from "../constants";

interface CommuteSectionProps {
  commute: CommuteKey;
  onSelect: (commute: CommuteKey) => void;
}

export default function CommuteSection({ commute, onSelect }: CommuteSectionProps) {
  return (
    <div className="space-y-2">
      <span className="text-sm font-semibold text-on-surface">Primary Daily Commute Mode</span>
      <div className="flex flex-wrap gap-2 pt-1">
        {COMMUTE_OPTIONS.map(({ key, label, icon: Icon }) => {
          const isSelected = commute === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(key)}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                isSelected
                  ? "bg-primary-fixed border border-primary text-on-primary-fixed font-semibold shadow-2xs"
                  : "bg-surface-container border border-transparent hover:border-outline-variant text-on-surface-variant"
              }`}
            >
              <Icon className={`w-4 h-4 ${isSelected ? "text-primary" : ""}`} aria-hidden="true" />
              <span>{label}</span>
              {isSelected && (
                <Check className="w-3.5 h-3.5 text-primary ml-0.5" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-on-surface-variant pl-1">
        Two-wheelers experience 3.4x higher particulate deposition during winter mornings compared
        to sealed transit.
      </p>
    </div>
  );
}
