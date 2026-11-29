import Link from "next/link";

export default function DashboardFooter() {
  return (
    <footer className="w-full bg-surface-container-lowest border-t border-outline-variant/30 py-4 px-8 text-on-surface-variant flex flex-wrap items-center justify-between gap-4 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold text-on-surface">VayuPulse</span>
        <span aria-hidden="true">•</span>
        <span>Hyperlocal Environmental Monitoring</span>
        <span aria-hidden="true">•</span>
        <span>Guidance is for awareness only and is not medical advice.</span>
      </div>
      <Link href="/onboarding" className="hover:text-primary transition-colors">
        Calibrate Household Profile
      </Link>
    </footer>
  );
}
