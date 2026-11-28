"use client";

import type { Dispatch, RefObject } from "react";
import type { ChatAction } from "@/hooks/chatReducer";

interface ChatLauncherButtonProps {
  chatOpen: boolean;
  dispatch: Dispatch<ChatAction>;
  chatLauncherRef: RefObject<HTMLButtonElement | null>;
}

export default function ChatLauncherButton({
  chatOpen,
  dispatch,
  chatLauncherRef,
}: ChatLauncherButtonProps) {
  return (
    <button
      ref={chatLauncherRef}
      type="button"
      onClick={() => dispatch({ type: "TOGGLE_OPEN" })}
      aria-expanded={chatOpen}
      aria-controls="vayu-chat-dialog"
      aria-label={chatOpen ? "Close VayuPulse AI Chat" : "Open VayuPulse AI Chat"}
      className={`pointer-events-auto h-14 px-5 rounded-2xl text-on-primary shadow-[0_4px_16px_rgba(11,87,208,0.3)] hover:shadow-[0_6px_20px_rgba(11,87,208,0.4)] flex items-center gap-3 transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)] cursor-pointer active:scale-95 ${
        chatOpen ? "bg-primary ring-2 ring-primary-fixed" : "bg-primary-container hover:bg-primary"
      }`}
    >
      <div className="relative flex items-center justify-center" aria-hidden="true">
        <span
          className={`material-symbols-outlined text-2xl transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${
            chatOpen ? "rotate-90 scale-90" : "rotate-0 scale-100"
          }`}
        >
          {chatOpen ? "close" : "auto_awesome"}
        </span>
        {!chatOpen && (
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-secondary-fixed-dim border-2 border-primary-container" />
        )}
      </div>
      <span className="text-sm font-semibold tracking-tight font-headline">
        {chatOpen ? "Close Chat" : "Ask VayuPulse"}
      </span>
      <span
        aria-hidden="true"
        className={`material-symbols-outlined text-lg opacity-85 transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${
          chatOpen ? "rotate-180" : "rotate-0"
        }`}
      >
        keyboard_arrow_up
      </span>
    </button>
  );
}
