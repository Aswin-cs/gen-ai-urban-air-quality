"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { STORAGE_KEYS } from "@/lib/constants";

interface DeleteAccountDialogProps {
  open: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}

function clearLocalUserData() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEYS.activePlan);
    localStorage.removeItem(STORAGE_KEYS.userProfile);
    localStorage.removeItem(STORAGE_KEYS.progress);
  } catch {
    // Ignore storage errors in restricted browser modes
  }
}

interface DialogKeyEvent {
  key: string;
  shiftKey: boolean;
  preventDefault: () => void;
}

function handleDialogKeyDown(
  e: DialogKeyEvent,
  opts: {
    isDeleting: boolean;
    onClose: () => void;
    first: HTMLButtonElement | null;
    last: HTMLButtonElement | null;
  }
) {
  if (e.key === "Escape") {
    e.preventDefault();
    if (!opts.isDeleting) opts.onClose();
    return;
  }
  if (e.key !== "Tab" || !opts.first || !opts.last) return;
  if (e.shiftKey && document.activeElement === opts.first) {
    e.preventDefault();
    opts.last.focus();
  } else if (!e.shiftKey && document.activeElement === opts.last) {
    e.preventDefault();
    opts.first.focus();
  }
}

function useDeleteDialogEffects(opts: {
  open: boolean;
  isDeleting: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  cancelBtnRef: React.RefObject<HTMLButtonElement | null>;
  confirmBtnRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const { open, isDeleting, onClose, triggerRef, cancelBtnRef, confirmBtnRef } = opts;
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      cancelBtnRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open, triggerRef, cancelBtnRef]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) =>
      handleDialogKeyDown(e, {
        isDeleting,
        onClose,
        first: cancelBtnRef.current,
        last: confirmBtnRef.current,
      });
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isDeleting, onClose, cancelBtnRef, confirmBtnRef]);
}

export default function DeleteAccountDialog({
  open,
  onClose,
  triggerRef,
}: DeleteAccountDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useDeleteDialogEffects({
    open,
    isDeleting,
    onClose,
    triggerRef,
    cancelBtnRef,
    confirmBtnRef,
  });

  if (!open) return null;

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(data?.error?.message || "Could not delete account.");
      }
      clearLocalUserData();
      onClose();
      await signOut({ callbackUrl: "/" });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete account.");
      setIsDeleting(false);
    }
  };

  const onButtonKeyDown = (e: DialogKeyEvent) =>
    handleDialogKeyDown(e, {
      isDeleting,
      onClose,
      first: cancelBtnRef.current,
      last: confirmBtnRef.current,
    });

  return (
    <div className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        aria-describedby="delete-account-desc"
        className="w-full max-w-md rounded-3xl bg-surface-container-lowest border border-outline-variant shadow-2xl p-6 flex flex-col gap-4"
      >
        <h2 id="delete-account-title" className="text-lg font-bold text-on-surface">
          Delete your account &amp; data?
        </h2>
        <p id="delete-account-desc" className="text-xs text-on-surface-variant leading-relaxed">
          This permanently deletes your household profile, saved AI air plans, and trip plans from
          VayuPulse and signs you out. This action cannot be undone.
        </p>
        {errorMsg && (
          <p role="alert" className="text-xs text-error bg-error-container/40 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            onKeyDown={onButtonKeyDown}
            className="min-h-10 px-4 py-2 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Cancel
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            onKeyDown={onButtonKeyDown}
            disabled={isDeleting}
            onClick={() => void handleConfirmDelete()}
            className="min-h-10 px-4 py-2 rounded-full bg-error text-on-error text-xs font-semibold cursor-pointer hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
          >
            {isDeleting ? "Deleting..." : "Delete my data"}
          </button>
        </div>
      </div>
    </div>
  );
}
