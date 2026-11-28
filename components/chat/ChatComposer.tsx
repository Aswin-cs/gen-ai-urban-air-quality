"use client";

import type { FormEvent, RefObject } from "react";
import type { ChatImageAttachment } from "@/hooks/chatReducer";

interface ChatComposerProps {
  chatInput: string;
  onChangeInput: (val: string) => void;
  chatImage: ChatImageAttachment | null;
  planningAssistMode: boolean;
  isAiReplying: boolean;
  onSubmit: (e?: FormEvent) => void;
  chatFileInputRef: RefObject<HTMLInputElement | null>;
  chatTextareaRef: RefObject<HTMLTextAreaElement | null>;
}

export default function ChatComposer({
  chatInput,
  onChangeInput,
  chatImage,
  planningAssistMode,
  isAiReplying,
  onSubmit,
  chatFileInputRef,
  chatTextareaRef,
}: ChatComposerProps) {
  const placeholder = chatImage
    ? "Ask about this image..."
    : planningAssistMode
      ? "Share your plans (e.g., gym at 7 AM, market at 5 PM)..."
      : "Ask about air quality, masks, windows...";

  return (
    <div className="flex items-end gap-1.5 bg-surface-container focus-within:bg-surface-container-lowest border border-transparent focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30 focus-within:shadow-xs rounded-3xl pl-2 pr-1.5 py-1.5 transition-all">
      <button
        type="button"
        disabled={isAiReplying}
        onClick={() => chatFileInputRef.current?.click()}
        aria-label="Upload 1 image (max 5 MB)"
        className="w-9 h-9 rounded-full hover:bg-surface-container-high text-on-surface-variant hover:text-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
        title="Upload 1 image (max 5 MB)"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-xl">
          add_photo_alternate
        </span>
      </button>
      <textarea
        ref={chatTextareaRef}
        rows={1}
        value={chatInput}
        onChange={(e) => {
          onChangeInput(e.target.value);
          const el = e.currentTarget;
          el.style.height = "auto";
          el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSubmit();
          }
        }}
        aria-label="Ask VayuPulse AI a question"
        placeholder={placeholder}
        className="flex-1 min-w-0 bg-transparent text-xs leading-5 text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:rounded placeholder:text-on-surface-variant resize-none py-2 max-h-28 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      />
      <button
        type="submit"
        disabled={isAiReplying || (!chatInput.trim() && !chatImage)}
        aria-label="Send message"
        className="w-9 h-9 rounded-full bg-primary-container hover:bg-primary disabled:bg-primary-fixed disabled:text-on-surface-variant text-on-primary flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed"
        title="Send"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-lg">
          arrow_upward
        </span>
      </button>
    </div>
  );
}
