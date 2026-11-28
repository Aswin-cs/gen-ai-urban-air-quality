"use client";

import type { ChatImageAttachment } from "@/hooks/chatReducer";

interface ChatImagePreviewProps {
  chatImage: ChatImageAttachment | null;
  chatImageError: string | null;
  onDismissImageError: () => void;
  onRemoveImage: () => void;
}

export default function ChatImagePreview({
  chatImage,
  chatImageError,
  onDismissImageError,
  onRemoveImage,
}: ChatImagePreviewProps) {
  return (
    <>
      {chatImageError && (
        <div
          role="alert"
          className="px-3 py-1.5 rounded-xl bg-error-container text-on-error-container text-xs font-medium flex items-center justify-between"
        >
          <span>{chatImageError}</span>
          <button
            type="button"
            aria-label="Dismiss image error"
            onClick={onDismissImageError}
            className="ml-2 text-on-error-container hover:opacity-75 cursor-pointer"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-sm">
              close
            </span>
          </button>
        </div>
      )}

      {chatImage && (
        <div className="flex items-center justify-between gap-2.5 p-2 rounded-2xl bg-surface-container border border-primary/25">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded data URL, cannot be optimized */}
            <img
              src={chatImage.data}
              alt=""
              width={40}
              height={40}
              className="w-10 h-10 rounded-xl object-cover border border-outline-variant shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold text-on-surface truncate">
                {chatImage.name}
              </span>
              <span className="text-xs text-on-surface-variant">
                {(chatImage.size / (1024 * 1024)).toFixed(2)} MB • Max 1 image
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Remove attached image"
            onClick={onRemoveImage}
            className="w-7 h-7 rounded-full hover:bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0 cursor-pointer"
            title="Remove image"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-base">
              close
            </span>
          </button>
        </div>
      )}
    </>
  );
}
