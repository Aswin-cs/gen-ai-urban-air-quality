"use client";

import { MaterialCircularProgress } from "@/components/MaterialLoader";
import type { SupportedLanguage } from "@/lib/validation";
import type { ChatMessageItem } from "@/types/airPlan";
import ChatMessageBubble from "./ChatMessageBubble";

interface ChatMessageListProps {
  messages: ChatMessageItem[];
  planningAssistMode: boolean;
  onOpenPlanningAssist: () => void;
  isAiReplying: boolean;
  isGeneratingTripPlan: boolean;
  selectedChatTripPlaces?: string;
  locationName?: string;
  language?: SupportedLanguage;
}

export default function ChatMessageList({
  messages,
  planningAssistMode,
  onOpenPlanningAssist,
  isAiReplying,
  isGeneratingTripPlan,
  selectedChatTripPlaces,
  locationName,
  language,
}: ChatMessageListProps) {
  const statusText = isGeneratingTripPlan
    ? "Building your Trip & Outdoor Air Plan..."
    : selectedChatTripPlaces
      ? `Checking live air quality for ${selectedChatTripPlaces}...`
      : `Checking ${locationName ? locationName.split(",")[0] : "local"} air telemetry...`;

  return (
    <div
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Chat messages"
      className="flex-1 p-4 overflow-y-auto flex flex-col gap-3.5 bg-surface-container-lowest"
    >
      {messages.map((msg, index) => (
        <ChatMessageBubble
          key={index}
          msg={msg}
          planningAssistMode={planningAssistMode}
          onOpenPlanningAssist={onOpenPlanningAssist}
          language={language}
        />
      ))}

      {(isAiReplying || isGeneratingTripPlan) && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 self-start max-w-[88%] animate-fade-in"
        >
          <div className="w-7 h-7 rounded-xl bg-primary-fixed text-primary flex items-center justify-center shrink-0">
            <MaterialCircularProgress size={16} strokeWidth={5} />
          </div>
          <div className="px-4 py-2.5 rounded-[20px] rounded-tl-[6px] bg-surface-container text-xs text-on-surface-variant font-medium flex items-center gap-2">
            <span>{statusText}</span>
            <span aria-hidden="true" className="inline-flex items-center gap-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.2s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.1s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
