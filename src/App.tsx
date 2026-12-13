import React, { useCallback, useEffect, useState } from 'react';
import { AuthGateScreen } from './components/AuthGateScreen';
import {
  LayoutShell,
  NAV_ITEMS,
  OVERVIEW_SUB_TABS,
  type DashboardPageKey,
  type OverviewSubTabKey,
} from './components/LayoutShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { TicketingProvider, useTicketing } from './context/TicketingContext';
import { USE_FIREBASE } from './firebase/config';
import { ClubsLiabilityPage } from './pages/ClubsLiabilityPage';
import { GovernancePage } from './pages/GovernancePage';
import { LoyaltyDelegationPage } from './pages/LoyaltyDelegationPage';
import { ModerationPage } from './pages/ModerationPage';
import { OverviewPage } from './pages/OverviewPage';
import { SeatDamageAuditPage } from './pages/SeatDamageAuditPage';

const VALID_PAGES = new Set<DashboardPageKey>(NAV_ITEMS.map((item) => item.key));
const VALID_OVERVIEW_TABS = new Set<OverviewSubTabKey>(
  OVERVIEW_SUB_TABS.map((t) => t.key)
);

function parseRouteFromHash(): {
  page: DashboardPageKey;
  overviewTab: OverviewSubTabKey;
} {
  const cleaned = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const [segment, subSegment] = cleaned.split('/');

  if (segment === 'overview') {
    const tab =
      subSegment && VALID_OVERVIEW_TABS.has(subSegment as OverviewSubTabKey)
        ? (subSegment as OverviewSubTabKey)
        : 'summary';
    return { page: 'overview', overviewTab: tab };
  }

  if (VALID_PAGES.has(segment as DashboardPageKey)) {
    return { page: segment as DashboardPageKey, overviewTab: 'summary' };
  }

  return { page: 'overview', overviewTab: 'summary' };
}

function buildHash(page: DashboardPageKey, overviewTab?: OverviewSubTabKey): string {
  if (page === 'overview' && overviewTab && overviewTab !== 'summary') {
    return `#/overview/${overviewTab}`;
  }
  return `#/${page}`;
}

const DashboardRouter: React.FC = () => {
  const { session, authLoading } = useAuth();
  const { loading, snapshot, seeding, seedDemoFirestore } = useTicketing();
  const initialRoute = parseRouteFromHash();
  const [activePage, setActivePage] = useState<DashboardPageKey>(initialRoute.page);
  const [activeOverviewTab, setActiveOverviewTab] = useState<OverviewSubTabKey>(
    initialRoute.overviewTab
  );

  const navigateTo = useCallback(
    (page: DashboardPageKey, overviewTab?: OverviewSubTabKey) => {
      const nextTab =
        page === 'overview' ? overviewTab || 'summary' : activeOverviewTab;
      setActivePage(page);
      if (page === 'overview') {
        setActiveOverviewTab(nextTab);
      }
      const targetHash = buildHash(page, page === 'overview' ? nextTab : undefined);
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    },
    [activeOverviewTab]
  );

  useEffect(() => {
    const handleHashChange = () => {
      if (!session) return;
      const parsed = parseRouteFromHash();
      setActivePage(parsed.page);
      setActiveOverviewTab(parsed.overviewTab);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [session]);

  useEffect(() => {
    if (authLoading) return;
    if (!session) {
      if (window.location.hash && window.location.hash !== '#/login') {
        window.history.replaceState(null, '', '#/login');
      }
      return;
    }
    const parsed = parseRouteFromHash();
    setActivePage(parsed.page);
    setActiveOverviewTab(parsed.overviewTab);
    const expectedHash = buildHash(parsed.page, parsed.overviewTab);
    if (window.location.hash !== expectedHash) {
      window.history.replaceState(null, '', expectedHash);
    }
  }, [session, authLoading]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl px-8 py-6 text-sm font-semibold text-slate-600 dark:text-slate-300 shadow-bento dark:shadow-bento-dark">
          {USE_FIREBASE
            ? 'Verifying Firebase Authentication session...'
            : 'Loading governance session...'}
        </div>
      </div>
    );
  }

  // Render login screen until an admin session is active
  if (!session) {
    return <AuthGateScreen />;
  }

  const isEmptyRepository =
    snapshot &&
    snapshot.clubs.length === 0 &&
    snapshot.matches.length === 0 &&
    snapshot.tickets.length === 0;

  return (
    <LayoutShell
      activePage={activePage}
      activeOverviewTab={activeOverviewTab}
      onSelectPage={navigateTo}
    >
      {loading ? (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-12 text-center text-sm text-slate-500">
          {USE_FIREBASE
            ? 'Syncing Cloud Firestore stadium governance collections...'
            : 'Loading stadium governance ledger...'}
        </div>
      ) : isEmptyRepository ? (
        <div className="rounded-3xl border border-amber-200 dark:border-amber-800/80 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl p-8 text-center space-y-4 shadow-bento dark:shadow-bento-dark">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {USE_FIREBASE
              ? 'Cloud Firestore Collections Are Empty'
              : 'Governance Ledger Is Empty'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
            Click below to seed demo Ghanaian clubs, matches, segregated seats, supporters,
            tickets, and seat damage incidents.
          </p>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void seedDemoFirestore()}
            className="rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold px-6 py-3 text-sm transition shadow-sm"
          >
            {seeding
              ? 'Seeding Demo Data...'
              : USE_FIREBASE
                ? 'Seed Demo Firestore Data'
                : 'Seed Demo Governance Data'}
          </button>
        </div>
      ) : (
        <>
          {activePage === 'overview' && (
            <OverviewPage
              activeTab={activeOverviewTab}
              onSelectTab={(tab) => navigateTo('overview', tab)}
              onNavigate={navigateTo}
            />
          )}
          {activePage === 'clubs' && <ClubsLiabilityPage onNavigate={navigateTo} />}
          {activePage === 'audit' && <SeatDamageAuditPage onNavigate={navigateTo} />}
          {activePage === 'loyalty' && <LoyaltyDelegationPage onNavigate={navigateTo} />}
          {activePage === 'moderation' && <ModerationPage />}
          {activePage === 'governance' && <GovernancePage onNavigate={navigateTo} />}
        </>
      )}
    </LayoutShell>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <TicketingProvider>
          <DashboardRouter />
        </TicketingProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
