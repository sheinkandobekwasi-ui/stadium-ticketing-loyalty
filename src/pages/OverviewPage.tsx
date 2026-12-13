import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  MapPin,
  QrCode,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react';
import { BentoCard, KpiBentoCard, StatusBadge } from '../components/BentoCard';
import {
  MatchRevenueBarChart,
  StadiumStandDiagramCard,
  StandOccupancyMeter,
} from '../components/Charts';
import { ClubLogoUploader } from '../components/ClubLogoUploader';
import {
  OVERVIEW_SUB_TABS,
  type DashboardPageKey,
  type OverviewSubTabKey,
} from '../components/LayoutShell';
import { useAuth } from '../context/AuthContext';
import { useTicketing } from '../context/TicketingContext';
import { formatDateTime, formatGHS } from '../utils/formatters';

export const OverviewPage: React.FC<{
  activeTab: OverviewSubTabKey;
  onSelectTab: (tab: OverviewSubTabKey) => void;
  onNavigate: (page: DashboardPageKey, overviewTab?: OverviewSubTabKey) => void;
}> = ({ activeTab, onSelectTab, onNavigate }) => {
  const { snapshot, recordGateCheckIn, moderateRecord, notify } = useTicketing();
  const { session, permissions } = useAuth();
  const [selectedTicketId, setSelectedTicketId] = useState('');
  const [gateName, setGateName] = useState('North Gate A');
  const [submitting, setSubmitting] = useState(false);
  const [bowlMatchId, setBowlMatchId] = useState('');

  const metrics = useMemo(() => {
    if (!snapshot) return null;

    const paidTransactions = snapshot.transactions.filter(
      (t) => t.paymentStatus === 'paid'
    );
    const totalRevenueGHS = paidTransactions.reduce(
      (sum, t) => sum + t.totalAmountGHS,
      0
    );

    const totalSoldTickets = snapshot.tickets.length;
    const activeCheckIns = snapshot.attendance_logs.length;

    const totalSeats = snapshot.seats.length || 1;
    const occupiedSeats = snapshot.seats.filter(
      (s) => s.status === 'sold' || s.status === 'locked'
    ).length;
    const occupancyPct = Math.round((occupiedSeats / totalSeats) * 100);

    const pendingDamageTaxGHS = snapshot.clubs.reduce(
      (sum, c) => sum + c.totalDamageTaxOwed,
      0
    );

    const checkedInByMatch: Record<string, number> = {};
    for (const log of snapshot.attendance_logs) {
      checkedInByMatch[log.matchId] = (checkedInByMatch[log.matchId] || 0) + 1;
    }

    const channelTotals = {
      momo: paidTransactions
        .filter((t) => t.paymentChannel === 'momo')
        .reduce((s, t) => s + t.totalAmountGHS, 0),
      card: paidTransactions
        .filter((t) => t.paymentChannel === 'card')
        .reduce((s, t) => s + t.totalAmountGHS, 0),
      bank: paidTransactions
        .filter((t) => t.paymentChannel === 'bank')
        .reduce((s, t) => s + t.totalAmountGHS, 0),
    };

    const validTickets = snapshot.tickets.filter((t) => t.status === 'valid');

    return {
      totalRevenueGHS,
      totalSoldTickets,
      activeCheckIns,
      occupancyPct,
      occupiedSeats,
      totalSeats,
      pendingDamageTaxGHS,
      checkedInByMatch,
      channelTotals,
      validTickets,
    };
  }, [snapshot]);

  if (!snapshot || !metrics) {
    return null;
  }

  const effectiveTicketId =
    selectedTicketId && metrics.validTickets.some((t) => t.ticketId === selectedTicketId)
      ? selectedTicketId
      : metrics.validTickets[0]?.ticketId || '';

  const effectiveBowlMatchId =
    bowlMatchId && snapshot.matches.some((m) => m.matchId === bowlMatchId)
      ? bowlMatchId
      : snapshot.matches[0]?.matchId || '';

  const bowlMatchSeats = snapshot.seats.filter(
    (s) => s.matchId === effectiveBowlMatchId
  );

  const handleQuickGateScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTicketId || !session) return;
    setSubmitting(true);
    try {
      await recordGateCheckIn({
        ticketId: effectiveTicketId,
        gateName,
        verifiedByAdminUid: session.adminId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTeamLogo = async (
    clubId: string,
    clubName: string,
    dataUrl: string
  ) => {
    await moderateRecord({
      collection: 'clubs',
      recordId: clubId,
      patch: { crestAsset: dataUrl },
      reason: `Updated local club crest for ${clubName}`,
      moderatedBy: session?.fullName || 'Admin',
    });
    notify('success', `Saved new local crest for ${clubName}.`);
  };

  return (
    <div className="space-y-5">
      {/* Sub-Navigation Tab Bar */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-2 shadow-sm">
        <div
          role="tablist"
          aria-label="Overview & Analytics Views"
          className="flex flex-wrap items-center gap-1.5"
        >
          {OVERVIEW_SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(tab.key)}
                className={`flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: EXECUTIVE SUMMARY */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          {/* Hero Banner */}
          <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white p-6 sm:p-7 border border-slate-800 shadow-bento-dark flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div>
              <button
                type="button"
                onClick={() => onSelectTab('matches')}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 px-3 py-1 text-xs font-semibold text-emerald-300 transition"
              >
                <Activity className="w-3.5 h-3.5" />
                Matchday Governance Live • {snapshot.matches.length} Active Fixtures
              </button>
              <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
                Stadium Operations &amp; Accountability Overview
              </h1>
              <p className="mt-1.5 text-sm text-slate-300 max-w-2xl">
                Every ticket is bound to a verified Ghana Card or Guardian ID, segregated by
                club stand, and backed by club property-damage revenue taxation in GH₵.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 transition"
              >
                <ClipboardCheck className="w-4 h-4" />
                Audit Damaged Seat
              </button>
              <button
                type="button"
                onClick={() => onNavigate('clubs')}
                className="rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 transition"
              >
                Club Liability Portal
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Clickable Bento KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiBentoCard
              label="Total Tickets Sold"
              value={formatGHS(metrics.totalRevenueGHS)}
              hint={`${metrics.totalSoldTickets} identity-bound tickets`}
              icon={Ticket}
              accent="emerald"
              trend="View Revenues →"
              onClick={() => onSelectTab('revenues')}
            />
            <KpiBentoCard
              label="Active Gate Check-Ins"
              value={String(metrics.activeCheckIns)}
              hint={`${metrics.validTickets.length} valid tickets awaiting entry`}
              icon={QrCode}
              accent="indigo"
              trend="View Gate →"
              onClick={() => onSelectTab('attendance')}
            />
            <KpiBentoCard
              label="Fandom Stand Occupancy"
              value={`${metrics.occupancyPct}%`}
              hint={`${metrics.occupiedSeats} of ${metrics.totalSeats} tracked seats`}
              icon={Users}
              accent="amber"
              trend="View Bowl →"
              onClick={() => onSelectTab('bowl')}
            />
            <KpiBentoCard
              label="Pending Damage Taxes"
              value={formatGHS(metrics.pendingDamageTaxGHS)}
              hint={`${snapshot.seat_incidents.length} audited seat incidents`}
              icon={ShieldAlert}
              accent="rose"
              trend="Open Audit →"
              onClick={() => onNavigate('audit')}
            />
          </div>

          {/* Dedicated Sub-View Launch Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                key: 'matches' as OverviewSubTabKey,
                title: 'Matches & Club Crests',
                desc: 'Inspect fixtures, seat utilization, and upload local club logos.',
                stat: `${snapshot.matches.length} fixtures`,
                icon: CalendarDays,
              },
              {
                key: 'revenues' as OverviewSubTabKey,
                title: 'Revenues (GH₵)',
                desc: 'Matchday GH₵ charts, MoMo/Card/Bank channels, and net club payouts.',
                stat: formatGHS(metrics.totalRevenueGHS),
                icon: Coins,
              },
              {
                key: 'attendance' as OverviewSubTabKey,
                title: 'Gate Attendance',
                desc: 'Quick turnstile check-in scanner and verified fan attendance logs.',
                stat: `${metrics.activeCheckIns} verified scans`,
                icon: QrCode,
              },
              {
                key: 'bowl' as OverviewSubTabKey,
                title: 'Stadium Stands / Bowl',
                desc: 'Segregated North/South/East/West bowl diagram and seat map.',
                stat: `${metrics.occupancyPct}% filled`,
                icon: MapPin,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => onSelectTab(card.key)}
                  className="group rounded-3xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/90 p-5 text-left shadow-bento dark:shadow-bento-dark hover:border-emerald-400/80 dark:hover:border-emerald-600/80 transition flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {card.stat}
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {card.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
                    Open {card.title}
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MATCHES */}
      {activeTab === 'matches' && (
        <BentoCard
          title="Scheduled &amp; Live Match Fixtures"
          subtitle="Manage matchday pairings, upload local club crests for teams playing, and jump to ticket issuance"
          action={
            <button
              type="button"
              onClick={() => onNavigate('moderation')}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              Schedule Match / Issue Tickets
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {snapshot.matches.map((match) => {
              const home = snapshot.clubs.find((c) => c.clubId === match.homeClubId);
              const away = snapshot.clubs.find((c) => c.clubId === match.awayClubId);
              const matchSeats = snapshot.seats.filter((s) => s.matchId === match.matchId);
              const soldCount = matchSeats.filter((s) => s.status === 'sold').length;
              const matchRev = snapshot.transactions
                .filter((t) => t.matchId === match.matchId && t.paymentStatus === 'paid')
                .reduce((sum, t) => sum + t.totalAmountGHS, 0);

              return (
                <div
                  key={match.matchId}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-slate-500">
                      {match.matchId}
                    </span>
                    <StatusBadge
                      tone={
                        match.status === 'live'
                          ? 'emerald'
                          : match.status === 'completed'
                            ? 'slate'
                            : match.status === 'postponed'
                              ? 'rose'
                              : 'indigo'
                      }
                      onClick={() => onNavigate('moderation')}
                      title="Moderate fixture in Matches & Moderation"
                    >
                      {match.status}
                    </StatusBadge>
                  </div>

                  {/* Teams Playing + Local Crest Uploader */}
                  <div className="grid grid-cols-2 gap-3">
                    {home && (
                      <div className="rounded-xl border border-slate-200/70 dark:border-slate-700/70 bg-white dark:bg-slate-900 p-2.5 flex flex-col gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={home.crestAsset}
                            alt={home.clubName}
                            className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-0.5 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">
                              Home
                            </span>
                            <p className="text-xs font-bold truncate">{home.clubName}</p>
                          </div>
                        </div>
                        <ClubLogoUploader
                          compact
                          value={home.crestAsset}
                          bucketKey={home.clubId}
                          clubLabel={home.clubName}
                          disabled={!permissions.canManageClubs && !permissions.canModerateRecords}
                          onChange={(url) =>
                            handleUpdateTeamLogo(home.clubId, home.clubName, url)
                          }
                        />
                      </div>
                    )}

                    {away && (
                      <div className="rounded-xl border border-slate-200/70 dark:border-slate-700/70 bg-white dark:bg-slate-900 p-2.5 flex flex-col gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={away.crestAsset}
                            alt={away.clubName}
                            className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-0.5 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">
                              Away
                            </span>
                            <p className="text-xs font-bold truncate">{away.clubName}</p>
                          </div>
                        </div>
                        <ClubLogoUploader
                          compact
                          value={away.crestAsset}
                          bucketKey={away.clubId}
                          clubLabel={away.clubName}
                          disabled={!permissions.canManageClubs && !permissions.canModerateRecords}
                          onChange={(url) =>
                            handleUpdateTeamLogo(away.clubId, away.clubName, url)
                          }
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {match.venue}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDateTime(match.matchDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-emerald-600 dark:text-emerald-400">
                        Base {formatGHS(match.basePriceGHS)} • Rev {formatGHS(matchRev)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {soldCount}/{matchSeats.length} seats sold
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>
      )}

      {/* TAB 3: REVENUES (GH₵) */}
      {activeTab === 'revenues' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiBentoCard
              label="MTN / Telecel MoMo"
              value={formatGHS(metrics.channelTotals.momo)}
              hint="Mobile Money matchday settlement"
              icon={Coins}
              accent="amber"
            />
            <KpiBentoCard
              label="Visa / Mastercard"
              value={formatGHS(metrics.channelTotals.card)}
              hint="Online card checkout"
              icon={Ticket}
              accent="indigo"
            />
            <KpiBentoCard
              label="GhIPSS Bank Transfer"
              value={formatGHS(metrics.channelTotals.bank)}
              hint="Instant bank settlement"
              icon={ShieldAlert}
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <BentoCard
              className="lg:col-span-7"
              title="Match Revenue &amp; Gate Attendance"
              subtitle="Interactive GH₵ ticket sales vs. seats sold and verified stadium check-ins"
              action={
                <StatusBadge
                  tone="emerald"
                  onClick={() => onNavigate('governance')}
                  title="Inspect Local Storage & GH₵ Ledger"
                >
                  GH₵ Live Ledger
                </StatusBadge>
              }
            >
              <MatchRevenueBarChart
                matches={snapshot.matches}
                clubs={snapshot.clubs}
                seats={snapshot.seats}
                transactions={snapshot.transactions}
                checkedInByMatch={metrics.checkedInByMatch}
              />
            </BentoCard>

            <BentoCard
              className="lg:col-span-5"
              title="Club Net Revenue &amp; Tax Deductions"
              subtitle="Gross GH₵ minus property-damage repair taxes"
              action={
                <StatusBadge
                  tone="indigo"
                  onClick={() => onNavigate('clubs')}
                  title="Open Clubs & Liability Portal"
                >
                  Club Ledger
                </StatusBadge>
              }
            >
              <div className="space-y-2.5">
                {snapshot.clubs.map((club) => {
                  const gross = club.totalTicketRevenueGHS || 0;
                  const tax = club.totalDamageTaxOwed || 0;
                  const net = Math.max(0, gross - tax);
                  return (
                    <div
                      key={club.clubId}
                      className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={club.crestAsset}
                          alt={club.shortCode}
                          className="h-7 w-7 rounded-lg object-contain shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold truncate">{club.clubName}</p>
                          <p className="text-[11px] text-rose-600 dark:text-rose-400">
                            Tax: -{formatGHS(tax)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatGHS(net)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Gross {formatGHS(gross)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </BentoCard>
          </div>
        </div>
      )}

      {/* TAB 4: GATE ATTENDANCE */}
      {activeTab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <BentoCard
            className="lg:col-span-5"
            title="Quick Gate Check-In"
            subtitle="Scan a valid ticket to log attendance &amp; award loyalty points"
            action={
              <StatusBadge
                tone={permissions.canVerifyGate ? 'emerald' : 'slate'}
                onClick={() => onNavigate('governance')}
                title="View Gate Officer role permissions"
              >
                {permissions.canVerifyGate ? 'Gate Active' : 'View Only'}
              </StatusBadge>
            }
          >
            {metrics.validTickets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>All valid tickets have been checked in.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('moderation')}
                  className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                >
                  Issue a new ticket in Matches &amp; Moderation →
                </button>
              </div>
            ) : (
              <form onSubmit={handleQuickGateScan} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Valid Identity-Bound Ticket
                  </label>
                  <select
                    value={effectiveTicketId}
                    onChange={(e) => setSelectedTicketId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {metrics.validTickets.map((t) => (
                      <option key={t.ticketId} value={t.ticketId}>
                        {t.ticketId} — {t.occupantName} ({t.seatId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stadium Gate / Turnstile
                  </label>
                  <select
                    value={gateName}
                    onChange={(e) => setGateName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="North Gate A">North Gate A (Hearts Wing)</option>
                    <option value="South Gate B">South Gate B (Kotoko Wing)</option>
                    <option value="East Turnstile 2">East Turnstile 2</option>
                    <option value="West Family Gate">West Family Gate</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={!permissions.canVerifyGate || submitting}
                  className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 text-xs inline-flex items-center justify-center gap-2 transition"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? 'Verifying...' : 'Verify Gate Entry & Award Points'}
                </button>
                {!permissions.canVerifyGate && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Requires Gate Officer or Super Admin role.
                  </p>
                )}
              </form>
            )}
          </BentoCard>

          <BentoCard
            className="lg:col-span-7"
            title="Verified Gate Attendance Logs"
            subtitle="Turnstile entry scans linked to Ghana Card identities &amp; loyalty tiers"
            action={
              <button
                type="button"
                onClick={() => onNavigate('loyalty')}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Full Loyalty Leaderboard →
              </button>
            }
          >
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {snapshot.attendance_logs.map((log) => (
                <div
                  key={log.logId}
                  className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {log.occupantName}{' '}
                      <span className="font-mono text-[11px] text-slate-400">
                        ({log.ticketId})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {log.seatId} • {log.gateName} •{' '}
                      <span className="font-mono">{log.occupantGhanaCard}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge tone="emerald">+{log.pointsAwarded} pts</StatusBadge>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {formatDateTime(log.checkedInAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </BentoCard>
        </div>
      )}

      {/* TAB 5: FANDOM STADIUM STANDS / BOWL */}
      {activeTab === 'bowl' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <BentoCard
              className="lg:col-span-6"
              title="Fandom-Segregated Stadium Bowl"
              subtitle="Club stand allocations and seat utilization"
              action={
                <StatusBadge
                  tone="amber"
                  onClick={() => onNavigate('clubs')}
                  title="Manage club stands in Clubs & Liability"
                >
                  4 Wings
                </StatusBadge>
              }
            >
              <StadiumStandDiagramCard clubs={snapshot.clubs} seats={snapshot.seats} />
            </BentoCard>

            <BentoCard
              className="lg:col-span-6"
              title="Stand Capacity Meters"
              subtitle="Per-club designated stand fill rates"
            >
              <StandOccupancyMeter clubs={snapshot.clubs} seats={snapshot.seats} />
            </BentoCard>
          </div>

          <BentoCard
            title="Live Segregated Seat Grid by Fixture"
            subtitle="Inspect seat status and bound supporter stand assignment"
            action={
              <select
                aria-label="Select match for seat bowl"
                value={effectiveBowlMatchId}
                onChange={(e) => setBowlMatchId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
              >
                {snapshot.matches.map((m) => {
                  const h =
                    snapshot.clubs.find((c) => c.clubId === m.homeClubId)?.shortCode ||
                    'HOME';
                  const a =
                    snapshot.clubs.find((c) => c.clubId === m.awayClubId)?.shortCode ||
                    'AWAY';
                  return (
                    <option key={m.matchId} value={m.matchId}>
                      {h} vs {a} ({m.venue})
                    </option>
                  );
                })}
              </select>
            }
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {bowlMatchSeats.map((seat) => {
                const club = snapshot.clubs.find(
                  (c) => c.clubId === seat.assignedClubId
                );
                const ticket = snapshot.tickets.find(
                  (t) => t.matchId === seat.matchId && t.seatId === seat.seatId
                );
                return (
                  <div
                    key={seat.seatId}
                    className={`rounded-2xl border p-3 text-xs space-y-1 ${
                      ticket?.status === 'flagged'
                        ? 'border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30'
                        : seat.status === 'sold'
                          ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold">{seat.seatId}</span>
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        {club?.shortCode}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {seat.standName}
                    </p>
                    <p className="text-[11px] font-semibold truncate">
                      {ticket ? ticket.occupantName : 'Available'}
                    </p>
                  </div>
                );
              })}
            </div>
          </BentoCard>
        </div>
      )}
    </div>
  );
};
