"use client";

import Link from "next/link";
import type { Session } from "next-auth";
import { DASHBOARD_TAB_LABELS, type DashboardTab } from "@/hooks/useDashboardUi";
import type { UserProfileState } from "@/types/airPlan";
import SidebarAccountFooter from "./SidebarAccountFooter";

interface DashboardSidebarProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  mobileNavOpen: boolean;
  onCloseMobileNav: () => void;
  userMenuOpen: boolean;
  onToggleUserMenu: () => void;
  onCloseUserMenu: () => void;
  isRecalibrating: boolean;
  onRecalibrate: () => void;
  userProfile: UserProfileState;
  session: Session | null;
}

const NAV_TABS: Array<{ id: DashboardTab; icon: string; label: string }> = [
  { id: "daily-plan", icon: "today", label: DASHBOARD_TAB_LABELS["daily-plan"] },
  { id: "roadmap", icon: "route", label: DASHBOARD_TAB_LABELS.roadmap },
  { id: "indoor-air-lab", icon: "family_restroom", label: DASHBOARD_TAB_LABELS["indoor-air-lab"] },
  { id: "sustainable-swaps", icon: "eco", label: DASHBOARD_TAB_LABELS["sustainable-swaps"] },
  {
    id: "planning-assist",
    icon: "travel_explore",
    label: DASHBOARD_TAB_LABELS["planning-assist"],
  },
];

export default function DashboardSidebar({
  activeTab,
  onSelectTab,
  mobileNavOpen,
  onCloseMobileNav,
  userMenuOpen,
  onToggleUserMenu,
  onCloseUserMenu,
  isRecalibrating,
  onRecalibrate,
  userProfile,
  session,
}: DashboardSidebarProps) {
  return (
    <aside
      id="primary-sidebar"
      aria-label="Primary Sidebar"
      className={`fixed left-0 top-0 h-full w-[240px] md:w-[220px] bg-surface-container z-50 flex flex-col justify-between py-5 px-3 select-none border-r border-outline-variant transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${
        mobileNavOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full md:translate-x-0"
      }`}
    >
      <div className="flex flex-col gap-6">
        <Link href="/" className="flex items-center gap-3 px-3 group" aria-label="VayuPulse Home">
          <div
            className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-on-primary shadow-sm group-hover:scale-105 transition-transform"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-2xl">air</span>
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-lg text-on-surface leading-tight tracking-tight">
              VayuPulse
            </span>
            <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
              Clean Air AI
            </span>
          </div>
        </Link>

        <nav className="flex flex-col gap-1.5" aria-label="Dashboard sections">
          {NAV_TABS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobileNav();
                }}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-xl">
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="h-[1px] bg-outline-variant/40 my-2 mx-2" />

          <button
            type="button"
            onClick={() => {
              onCloseMobileNav();
              onRecalibrate();
            }}
            disabled={isRecalibrating}
            className="flex items-center gap-3 px-4 py-2.5 rounded-full text-xs font-medium text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all cursor-pointer"
          >
            <span
              aria-hidden="true"
              className={`material-symbols-outlined text-xl ${isRecalibrating ? "animate-spin text-primary" : ""}`}
            >
              refresh
            </span>
            <span>{isRecalibrating ? "Recalibrating..." : "Recalibrate Plan"}</span>
          </button>
        </nav>
      </div>

      <SidebarAccountFooter
        userProfile={userProfile}
        session={session}
        userMenuOpen={userMenuOpen}
        onToggleUserMenu={onToggleUserMenu}
        onCloseUserMenu={onCloseUserMenu}
      />
    </aside>
  );
}
