"use client";

import { signIn } from "next-auth/react";

export default function GuestModeBanner() {
  return (
    <div
      role="region"
      aria-label="Guest mode notice"
      className="rounded-2xl bg-primary-fixed/40 border border-primary/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-on-surface"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          aria-hidden="true"
          className="material-symbols-outlined text-lg text-primary shrink-0"
        >
          verified_user
        </span>
        <p className="leading-relaxed">
          <strong className="font-semibold">Guest mode:</strong> your profile and plan stay in this
          browser only. Sign in with Google to unlock saved progress, trip plans, auto-updates, and
          chat history.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void signIn("google", { callbackUrl: "/auth-check" })}
        className="min-h-9 px-3.5 py-1.5 rounded-full bg-primary text-on-primary font-semibold hover:opacity-95 transition-opacity cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        Sign in with Google
      </button>
    </div>
  );
}
