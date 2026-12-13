import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Database,
  HardDrive,
  Info,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useTicketing } from '../context/TicketingContext';
import { USE_FIREBASE } from '../firebase/config';

export type DashboardPageKey =
  | 'overview'
  | 'clubs'
  | 'audit'
  | 'loyalty'
  | 'moderation'
  | 'governance';

export type OverviewSubTabKey =
  | 'summary'
  | 'matches'
  | 'revenues'
  | 'attendance'
  | 'bowl';

export const OVERVIEW_SUB_TABS: Array<{
  key: OverviewSubTabKey;
  label: string;
  shortLabel: string;
  routeHash: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    key: 'summary',
    label: 'Executive Summary',
    shortLabel: 'Summary',
    routeHash: '#/overview',
    icon: LayoutDashboard,
  },
  {
    key: 'matches',
    label: 'Matches',
    shortLabel: 'Matches',
    routeHash: '#/overview/matches',
    icon: CalendarDays,
  },
  {
    key: 'revenues',
    label: 'Revenues (GH₵)',
    shortLabel: 'Revenues (GH₵)',
    routeHash: '#/overview/revenues',
    icon: Coins,
  },
  {
    key: 'attendance',
    label: 'Gate Attendance',
    shortLabel: 'Gate Attendance',
    routeHash: '#/overview/attendance',
    icon: QrCode,
  },
  {
    key: 'bowl',
    label: 'Fandom Stadium Stands/Bowl',
    shortLabel: 'Stands / Bowl',
    routeHash: '#/overview/bowl',
    icon: MapPin,
  },
];

export const NAV_ITEMS: Array<{
  key: DashboardPageKey;
  label: string;
  shortLabel: string;
  routeHash: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    key: 'overview',
    label: 'Overview & Analytics',
    shortLabel: 'Overview',
    routeHash: '#/overview',
    icon: LayoutDashboard,
  },
  {
    key: 'clubs',
    label: 'Clubs & Liability',
    shortLabel: 'Clubs',
    routeHash: '#/clubs',
    icon: ShieldAlert,
  },
  {
    key: 'audit',
    label: 'Seat Damage Audit',
    shortLabel: 'Damage Audit',
    routeHash: '#/audit',
    icon: ClipboardCheck,
  },
  {
    key: 'loyalty',
    label: 'Loyalty & Delegations',
    shortLabel: 'Loyalty',
    routeHash: '#/loyalty',
    icon: Award,
  },
  {
    key: 'moderation',
    label: 'Matches & Moderation',
    shortLabel: 'Moderation',
    routeHash: '#/moderation',
    icon: SlidersHorizontal,
  },
  {
    key: 'governance',
    label: 'Storage & Governance',
    shortLabel: 'Governance',
    routeHash: '#/governance',
    icon: HardDrive,
  },
];

export const LayoutShell: React.FC<{
  activePage: DashboardPageKey;
  activeOverviewTab: OverviewSubTabKey;
  onSelectPage: (page: DashboardPageKey, overviewTab?: OverviewSubTabKey) => void;
  children: React.ReactNode;
}> = ({ activePage, activeOverviewTab, onSelectPage, children }) => {
  const { theme, toggleTheme } = useTheme();
  const { session, signOut } = useAuth();
  const { toast, dismissToast, seedDemoFirestore, seeding } = useTicketing();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeNavItem = NAV_ITEMS.find((n) => n.key === activePage) || NAV_ITEMS[0];
  const activeOverviewSubItem =
    OVERVIEW_SUB_TABS.find((t) => t.key === activeOverviewTab) || OVERVIEW_SUB_TABS[0];

  const activeRouteLabel =
    activePage === 'overview' && activeOverviewTab !== 'summary'
      ? `${activeNavItem.label} • ${activeOverviewSubItem.label}`
      : activeNavItem.label;
  const activeRouteHash =
    activePage === 'overview' ? activeOverviewSubItem.routeHash : activeNavItem.routeHash;

  const handleNavigate = (key: DashboardPageKey, overviewTab?: OverviewSubTabKey) => {
    onSelectPage(key, overviewTab);
    setMobileNavOpen(false);
  };

  const renderSidebarContent = (isMobileDrawer = false) => (
    <div className="flex h-full flex-col justify-between gap-4 overflow-y-auto pr-0.5">
      {/* Top: Brand + Floating Route Rail */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => handleNavigate('overview', 'summary')}
            className="flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition"
          >
            <div className="h-9 w-9 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-800/60 shadow-sm shrink-0 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <span className="block font-bold text-sm leading-snug tracking-tight text-slate-900 dark:text-white">
                Stadium Ticketing &amp; Accountability System
              </span>
            </div>
          </button>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800/70"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary Governance Navigation" className="space-y-1.5">
          <p className="px-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Governance Views
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.key;
            return (
              <div key={item.key} className="space-y-1">
                <a
                  href={item.routeHash}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate(
                      item.key,
                      item.key === 'overview' ? 'summary' : undefined
                    );
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group relative flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold transition-all duration-200 ${
                    isActive
                      ? 'bg-slate-900/95 text-white dark:bg-emerald-500/95 dark:text-slate-950 shadow-md shadow-slate-900/15 dark:shadow-emerald-950/40'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        isActive
                          ? 'text-emerald-400 dark:text-slate-950 scale-105'
                          : 'text-slate-500 dark:text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-emerald-400 dark:bg-slate-950 shrink-0"
                    />
                  )}
                </a>

                {/* Overview Sub-Navigation Links */}
                {item.key === 'overview' && (
                  <div className="pl-4 pr-1 space-y-0.5">
                    {OVERVIEW_SUB_TABS.filter((t) => t.key !== 'summary').map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive =
                        activePage === 'overview' && activeOverviewTab === sub.key;
                      return (
                        <a
                          key={sub.key}
                          href={sub.routeHash}
                          onClick={(e) => {
                            e.preventDefault();
                            handleNavigate('overview', sub.key);
                          }}
                          aria-current={isSubActive ? 'page' : undefined}
                          className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition ${
                            isSubActive
                              ? 'bg-emerald-600/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'text-slate-500 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <SubIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{sub.shortLabel}</span>
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Interactive Admin Card, Theme Toggle, Reset & Sign Out */}
      <div className="space-y-2.5 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
        {session && (
          <button
            type="button"
            onClick={() => handleNavigate('governance')}
            title="Open Officer Permissions & Local Storage Governance Controls"
            className="w-full text-left rounded-2xl border border-slate-200/80 dark:border-slate-700/60 bg-white/65 dark:bg-slate-800/55 hover:border-emerald-400/70 dark:hover:border-emerald-600/70 p-3 space-y-1.5 transition"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {session.fullName}
              </p>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
              {session.role}
            </p>
            <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
              {session.badgeCode} • {session.email}
            </p>
          </button>
        )}

        <button
          type="button"
          disabled={seeding}
          onClick={() => void seedDemoFirestore()}
          title={
            USE_FIREBASE
              ? 'Batch-seed demo Ghanaian stadium data into Cloud Firestore'
              : 'Restore demo Ghanaian stadium data in local browser storage'
          }
          className="w-full rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/75 dark:bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 transition"
        >
          <Database className="w-3.5 h-3.5" />
          <span>
            {seeding
              ? 'Resetting Demo Data...'
              : USE_FIREBASE
                ? 'Seed Demo Firestore Data'
                : 'Reset Demo Data'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Light and Dark theme"
            className="rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-white/75 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
                <span>Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 inline-flex items-center justify-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-slate-100/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Subtle Ambient Backdrop for Glassmorphism Depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden print:hidden"
      >
        <div className="absolute -top-32 -left-20 h-96 w-96 rounded-full bg-emerald-300/20 dark:bg-emerald-500/10 blur-3xl" />
        <div className="absolute top-1/2 -right-24 h-96 w-96 rounded-full bg-amber-300/15 dark:bg-amber-500/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-sky-300/15 dark:bg-indigo-500/10 blur-3xl" />
      </div>

      {/* Desktop Glassmorphic Floating Sidebar */}
      <aside
        aria-label="Floating Glass Sidebar"
        className="hidden lg:flex print:hidden fixed top-4 bottom-4 left-4 z-40 w-72 flex-col rounded-3xl border border-white/75 dark:border-slate-700/60 bg-white/70 dark:bg-slate-900/65 backdrop-blur-xl p-4 shadow-[0_18px_45px_-14px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_50px_-14px_rgba(0,0,0,0.65)]"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile / Tablet Floating Glass Top Bar */}
      <header className="lg:hidden print:hidden sticky top-3 z-30 mx-3 sm:mx-5 mt-3 rounded-2xl border border-white/75 dark:border-slate-700/60 bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl px-4 py-2.5 shadow-bento dark:shadow-bento-dark flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation sidebar"
            className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 p-2 text-slate-700 dark:text-slate-200"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('overview', 'summary')}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <div className="h-8 w-8 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">
                Stadium Ticketing &amp; Accountability System
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {activeRouteLabel}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('governance')}
            title="Storage & Governance Controls"
            className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/80 dark:bg-emerald-950/50 p-2 text-emerald-700 dark:text-emerald-300"
          >
            <HardDrive className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 p-2 text-slate-700 dark:text-slate-200"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-600" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label="Sign out"
            className="rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/50 p-2 text-rose-600 dark:text-rose-300"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Glassmorphic Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden print:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
          />
          <aside className="relative z-10 m-3 w-72 max-w-[85vw] rounded-3xl border border-white/75 dark:border-slate-700/60 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl p-4 shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="relative z-10 flex-1 flex flex-col lg:pl-[19.5rem] print:pl-0">
        {/* Top Context Strip (Desktop) — Every status badge is clickable */}
        <div className="hidden lg:flex print:hidden items-center justify-between max-w-7xl w-full mx-auto px-6 pt-5 pb-1 gap-3">
          <button
            type="button"
            onClick={() => handleNavigate('overview', 'summary')}
            title="Return to Overview Summary"
            className="inline-flex items-center gap-2 rounded-full border border-white/70 dark:border-slate-800/80 bg-white/65 dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-800 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-sm transition"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Route: {activeRouteLabel}</span>
            <span className="text-slate-400 dark:text-slate-500 font-mono text-[11px]">
              ({activeRouteHash})
            </span>
          </button>

          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavigate('governance')}
              title="Open Local Storage & Governance Controls"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-md transition ${
                activePage === 'governance'
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-white/70 dark:border-slate-800/80 bg-white/65 dark:bg-slate-900/60 hover:border-emerald-400 text-slate-700 dark:text-slate-200'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{USE_FIREBASE ? 'Cloud Firestore Live' : 'Local Storage Active'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('overview', 'revenues')}
              title="View GH₵ Revenue & Club Settlement Ledger"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/70 dark:border-slate-800/80 bg-white/65 dark:bg-slate-900/60 hover:border-emerald-400 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shadow-sm transition"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>
                {USE_FIREBASE ? 'Transactional GH₵ Ledger' : 'GH₵ Governance Ledger'}
              </span>
            </button>
          </div>
        </div>

        {/* Toast Notification Banner */}
        {toast && (
          <div className="print:hidden max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
            <div
              role="status"
              className={`rounded-2xl border backdrop-blur-md px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium shadow-sm ${
                toast.type === 'success'
                  ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900 dark:bg-emerald-950/80 dark:border-emerald-800 dark:text-emerald-200'
                  : toast.type === 'error'
                    ? 'bg-rose-50/90 border-rose-200 text-rose-900 dark:bg-rose-950/80 dark:border-rose-800 dark:text-rose-200'
                    : 'bg-sky-50/90 border-sky-200 text-sky-900 dark:bg-sky-950/80 dark:border-sky-800 dark:text-sky-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                {toast.type === 'error' && <AlertTriangle className="w-4 h-4 shrink-0" />}
                {toast.type === 'info' && <Info className="w-4 h-4 shrink-0" />}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main View */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 print:p-0">
          {children}
        </main>

        {/* Footer */}
        <footer className="print:hidden border-t border-slate-200/70 dark:border-slate-800/80 py-4 px-4 sm:px-6 mt-auto">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => handleNavigate('governance')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition text-left"
            >
              Signed in as{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {session?.fullName}
              </strong>{' '}
              ({session?.role} • {session?.badgeCode})
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNavigate('governance')}
                className="hover:text-emerald-600 dark:hover:text-emerald-400 underline-offset-2 hover:underline transition"
              >
                {USE_FIREBASE
                  ? 'Firebase Authentication & Cloud Firestore'
                  : 'Local Browser Persistence'}
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => handleNavigate('overview', 'revenues')}
                className="hover:text-emerald-600 dark:hover:text-emerald-400 underline-offset-2 hover:underline transition"
              >
                Currency: Ghanaian Cedis (GH₵)
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
