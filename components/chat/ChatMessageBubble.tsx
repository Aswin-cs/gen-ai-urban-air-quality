"use client";

import { getContentLangAttr, type SupportedLanguage } from "@/lib/validation";
import type { ChatMessageItem } from "@/types/airPlan";
import UploadedImage from "./UploadedImage";

interface ChatMessageBubbleProps {
  msg: ChatMessageItem;
  planningAssistMode: boolean;
  onOpenPlanningAssist: () => void;
  language?: SupportedLanguage;
}

export default function ChatMessageBubble({
  msg,
  planningAssistMode,
  onOpenPlanningAssist,
  language,
}: ChatMessageBubbleProps) {
  const aiLang = msg.sender === "ai" ? getContentLangAttr(language) : undefined;
  return (
    <div
      className={`flex items-start gap-2.5 max-w-[88%] ${
        msg.sender === "user" ? "self-end flex-row-reverse" : "self-start"
      }`}
    >
      {msg.sender === "ai" && (
        <div
          aria-hidden="true"
          className="w-7 h-7 rounded-xl bg-primary-fixed text-primary flex items-center justify-center shrink-0 mt-0.5"
        >
          <span className="material-symbols-outlined text-base">auto_awesome</span>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <div
          lang={aiLang}
          className={`px-4 py-3 text-xs leading-relaxed whitespace-pre-line flex flex-col gap-2 ${
            msg.sender === "user"
              ? "bg-primary-container text-on-primary rounded-[20px] rounded-br-[6px] shadow-xs"
              : "bg-surface-container text-on-surface rounded-[20px] rounded-tl-[6px]"
          }`}
        >
          {msg.imageUrl && (
            <UploadedImage
              src={msg.imageUrl}
              alt={
                msg.text
                  ? `Photo you attached: ${msg.text.slice(0, 60)}`
                  : "Photo you attached to your message"
              }
              width={320}
              height={160}
              className="max-h-40 w-auto rounded-xl object-cover border border-white/20"
            />
          )}
          <span>{msg.text}</span>
          {msg.sender === "ai" && msg.suggestPlanningMode && !planningAssistMode && (
            <button
              type="button"
              onClick={onOpenPlanningAssist}
              className="mt-1 self-start px-3 py-1.5 rounded-full bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-sm">
                calendar_month
              </span>
              <span>Open Planning Assist Mode</span>
            </button>
          )}
        </div>
        <div
          className={`flex items-center gap-1.5 text-xs text-on-surface-variant px-1.5 ${
            msg.sender === "user" ? "justify-end" : "justify-start"
          }`}
        >
          <span>{msg.time}</span>
          {msg.tag && (
            <>
              <span aria-hidden="true">•</span>
              <span className="font-medium text-on-surface-variant">{msg.tag}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
