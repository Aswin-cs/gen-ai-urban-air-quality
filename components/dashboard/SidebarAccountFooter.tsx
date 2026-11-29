"use client";

import { useCallback, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Session } from "next-auth";
import { signIn, signOut } from "next-auth/react";
import type { UserProfileState } from "@/types/airPlan";
import DeleteAccountDialog from "./DeleteAccountDialog";

async function downloadUserExport() {
  const res = await fetch("/api/user/export", { cache: "no-store" });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "vayupulse-data.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function SidebarAccountMenu({
  session,
  onCloseUserMenu,
  onOpenDeleteDialog,
}: {
  session: Session | null;
  onCloseUserMenu: () => void;
  onOpenDeleteDialog: () => void;
}) {
  return (
    <div
      role="menu"
      aria-label="Account options"
      className="absolute bottom-16 left-2 right-2 bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant p-2 z-50 animate-scale-in"
    >
      <Link
        role="menuitem"
        href="/onboarding"
        onClick={onCloseUserMenu}
        className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-container-low rounded-xl transition-colors"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-base text-primary">
          tune
        </span>
        <span>Edit Air Profile</span>
      </Link>
      {session?.user ? (
        <>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              onCloseUserMenu();
              void downloadUserExport();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-container-low rounded-xl transition-colors cursor-pointer text-left"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-base text-primary">
              save
            </span>
            <span>Download my data</span>
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              onCloseUserMenu();
              onOpenDeleteDialog();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-error hover:bg-error-container/40 rounded-xl transition-colors cursor-pointer text-left"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-base text-error">
              delete
            </span>
            <span>Delete my data</span>
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              onCloseUserMenu();
              void signOut();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-error hover:bg-error-container/40 rounded-xl transition-colors cursor-pointer text-left"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-base text-error">
              logout
            </span>
            <span>Sign Out</span>
          </button>
        </>
      ) : (
        <button
          role="menuitem"
          type="button"
          onClick={() => {
            onCloseUserMenu();
            void signIn("google", { callbackUrl: "/auth-check" });
          }}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-primary hover:bg-primary-fixed/40 rounded-xl transition-colors cursor-pointer text-left"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-base">
            login
          </span>
          <span>Sign In</span>
        </button>
      )}
    </div>
  );
}

export default function SidebarAccountFooter({
  userProfile,
  session,
  userMenuOpen,
  onToggleUserMenu,
  onCloseUserMenu,
}: {
  userProfile: UserProfileState;
  session: Session | null;
  userMenuOpen: boolean;
  onToggleUserMenu: () => void;
  onCloseUserMenu: () => void;
}) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const handleCloseDeleteDialog = useCallback(() => setDeleteDialogOpen(false), []);

  return (
    <div className="flex flex-col gap-2 pt-4 border-t border-outline-variant/30 relative">
      {userProfile.location && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-container-low">
          <span aria-hidden="true" className="material-symbols-outlined text-secondary text-xl">
            family_restroom
          </span>
          <div className="flex flex-col min-w-0">
            <span className="text-xs text-on-surface-variant truncate font-semibold uppercase tracking-wider">
              Household
            </span>
            <span className="text-xs font-semibold text-on-surface truncate">
              {userProfile.location.split(",")[0]}
            </span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between px-2 py-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {session?.user?.image ? (
            <Image
              src={session.user.image}
              alt=""
              width={32}
              height={32}
              className="w-8 h-8 rounded-full object-cover border border-surface-container"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-on-primary font-bold text-xs shrink-0">
              <span aria-hidden="true" className="material-symbols-outlined text-lg">
                person
              </span>
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-semibold text-on-surface truncate">
              {session?.user?.name || "User"}
            </span>
            <span className="text-xs text-on-surface-variant truncate">
              {session?.user ? "Google User" : "Guest"}
            </span>
          </div>
        </div>
        <button
          ref={menuTriggerRef}
          type="button"
          onClick={onToggleUserMenu}
          aria-label="Account menu"
          aria-expanded={userMenuOpen}
          aria-haspopup="menu"
          className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-full hover:bg-surface-container cursor-pointer"
          title="Account Menu"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-xl">
            more_vert
          </span>
        </button>
      </div>

      {userMenuOpen && (
        <SidebarAccountMenu
          session={session}
          onCloseUserMenu={onCloseUserMenu}
          onOpenDeleteDialog={() => setDeleteDialogOpen(true)}
        />
      )}
      <DeleteAccountDialog
        open={deleteDialogOpen}
        onClose={handleCloseDeleteDialog}
        triggerRef={menuTriggerRef}
      />
    </div>
  );
}
