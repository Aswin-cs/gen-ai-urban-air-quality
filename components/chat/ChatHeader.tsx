"use client";

import type { RefObject } from "react";
import { getHeroRiskMeta } from "@/lib/airQuality";
import type { AirPlan, UserProfileState } from "@/types/airPlan";
import type { ChatAction, ChatState } from "@/hooks/chatReducer";
import type { Dispatch } from "react";

interface ChatHeaderProps {
  state: ChatState;
  dispatch: Dispatch<ChatAction>;
  userProfile: UserProfileState;
  aiPlan: AirPlan | null;
  shortLoc: string;
  chatLauncherRef: RefObject<HTMLButtonElement | null>;
}

export default function ChatHeader({
  state,
  dispatch,
  userProfile,
  aiPlan,
  shortLoc,
  chatLauncherRef,
}: ChatHeaderProps) {
  const handleReset = () => {
    const aqi = userProfile.aqi ?? 342;
    const aqiDesc = getHeroRiskMeta(aiPlan?.status?.risk_level, aqi).label;
    dispatch({
      type: "APPEND_MESSAGE",
      message: {
        sender: "ai",
        text: `Session recalibrated for ${shortLoc}. Ambient AQI is ${aqi} (${aqiDesc}), PM2.5 ${userProfile.pollutants?.pm25 ?? 178} µg/m³. Ask any follow-up question.`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        tag: `${shortLoc} Grounded Live`,
      },
    });
  };

  return (
    <div className="px-5 py-3.5 bg-surface-container-low border-b border-outline-variant flex items-center justify-between">
      <div className="flex items-center gap-3 min-w-0">
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-2xl bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center shrink-0 shadow-2xs"
        >
          <span className="material-symbols-outlined text-2xl">auto_awesome</span>
        </div>
        <div className="flex flex-col min-w-0">
          <span
            id="vayu-chat-title"
            className="text-sm font-bold text-on-surface truncate font-headline"
          >
            VayuPulse AI
          </span>
          <span className="text-xs text-on-surface-variant truncate">
            {userProfile.location
              ? `${shortLoc} • PM2.5 ${userProfile.pollutants?.pm25 ?? "--"} µg/m³`
              : "Grounded in the latest air-quality data"}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset conversation"
          className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          title="Reset Conversation"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-lg">
            restart_alt
          </span>
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: "TOGGLE_EXPANDED" })}
          aria-label={state.chatExpanded ? "Collapse chat view" : "Expand chat view"}
          aria-pressed={state.chatExpanded}
          className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          title={state.chatExpanded ? "Collapse view" : "Expand view"}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-lg">
            {state.chatExpanded ? "close_fullscreen" : "open_in_full"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            dispatch({ type: "SET_OPEN", open: false });
            chatLauncherRef.current?.focus();
          }}
          aria-label="Close chat"
          className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          title="Close"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-xl">
            keyboard_arrow_down
          </span>
        </button>
      </div>
    </div>
  );
}
