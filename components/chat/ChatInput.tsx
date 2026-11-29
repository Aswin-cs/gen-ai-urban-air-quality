"use client";

import type { ChangeEvent, FormEvent, RefObject } from "react";
import type { ChatImageAttachment, SelectedChatTrip } from "@/hooks/chatReducer";
import ChatComposer from "./ChatComposer";
import ChatImagePreview from "./ChatImagePreview";

interface ChatInputProps {
  chatInput: string;
  onChangeInput: (val: string) => void;
  chatImage: ChatImageAttachment | null;
  chatImageError: string | null;
  onDismissImageError: () => void;
  onRemoveImage: () => void;
  onSelectFile: (e: ChangeEvent<HTMLInputElement>) => void;
  selectedChatTrip: SelectedChatTrip | null;
  onClearSelectedTrip: () => void;
  planningAssistMode: boolean;
  isAiReplying: boolean;
  onSubmit: (e?: FormEvent) => void;
  chatFileInputRef: RefObject<HTMLInputElement | null>;
  chatTextareaRef: RefObject<HTMLTextAreaElement | null>;
}

export default function ChatInput({
  chatInput,
  onChangeInput,
  chatImage,
  chatImageError,
  onDismissImageError,
  onRemoveImage,
  onSelectFile,
  selectedChatTrip,
  onClearSelectedTrip,
  planningAssistMode,
  isAiReplying,
  onSubmit,
  chatFileInputRef,
  chatTextareaRef,
}: ChatInputProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="p-3 bg-surface-container-lowest border-t border-outline-variant flex flex-col gap-2"
    >
      <input
        type="file"
        ref={chatFileInputRef}
        accept="image/*"
        aria-label="Upload an image"
        onChange={onSelectFile}
        className="hidden"
      />

      {selectedChatTrip && (
        <div className="flex items-center justify-between gap-2 bg-primary-fixed/50 border border-primary/30 rounded-xl px-3 py-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span aria-hidden="true" className="material-symbols-outlined text-base text-primary">
              luggage
            </span>
            <span className="text-xs font-semibold text-on-primary-fixed-variant truncate">
              Asking about: {selectedChatTrip.title} (live AQI checked)
            </span>
          </div>
          <button
            type="button"
            aria-label="Clear selected trip"
            onClick={onClearSelectedTrip}
            className="text-on-primary-fixed-variant hover:text-on-surface text-xs font-bold shrink-0 cursor-pointer"
            title="Clear selected trip"
          >
            ✕
          </button>
        </div>
      )}

      <ChatImagePreview
        chatImage={chatImage}
        chatImageError={chatImageError}
        onDismissImageError={onDismissImageError}
        onRemoveImage={onRemoveImage}
      />

      <ChatComposer
        chatInput={chatInput}
        onChangeInput={onChangeInput}
        chatImage={chatImage}
        planningAssistMode={planningAssistMode}
        isAiReplying={isAiReplying}
        onSubmit={onSubmit}
        chatFileInputRef={chatFileInputRef}
        chatTextareaRef={chatTextareaRef}
      />
      <p className="text-[11px] text-on-surface-variant text-center px-2">
        AI guidance is for awareness, not medical advice.
      </p>
    </form>
  );
}
