import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Globe,
  QrCode,
  Search,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { BentoCard, KpiBentoCard, StatusBadge } from '../components/BentoCard';
import type { DashboardPageKey, OverviewSubTabKey } from '../components/LayoutShell';
import { useAuth } from '../context/AuthContext';
import { useTicketing } from '../context/TicketingContext';
import type { LoyaltyTier } from '../types/ticketing';
import { computeDelegationReadiness, formatDateTime } from '../utils/formatters';

export const LoyaltyDelegationPage: React.FC<{
  onNavigate?: (page: DashboardPageKey, overviewTab?: OverviewSubTabKey) => void;
}> = ({ onNavigate }) => {
  const { snapshot, recordGateCheckIn } = useTicketing();
  const { session, permissions } = useAuth();

  const [tierFilter, setTierFilter] = useState<'ALL' | LoyaltyTier>('ALL');
  const [search, setSearch] = useState('');
  const [ticketToScan, setTicketToScan] = useState('');
  const [gateName, setGateName] = useState('North Gate A');
  const [pointsAward, setPointsAward] = useState('120');
  const [scanning, setScanning] = useState(false);

  const rankedSupporters = useMemo(() => {
    if (!snapshot) return [];
    const q = search.trim().toLowerCase();
    return [...snapshot.users]
      .filter((u) => {
        const matchesTier = tierFilter === 'ALL' || u.loyaltyTier === tierFilter;
        const matchesQuery =
          !q ||
          u.fullName.toLowerCase().includes(q) ||
          u.ghanaCardId.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q);
        return matchesTier && matchesQuery;
      })
      .sort((a, b) => b.loyaltyPoints - a.loyaltyPoints);
  }, [snapshot, tierFilter, search]);

  if (!snapshot) return null;

  const goldCount = snapshot.users.filter((u) => u.loyaltyTier === 'Gold/VIP').length;
  const silverCount = snapshot.users.filter((u) => u.loyaltyTier === 'Silver').length;
  const afconReadyCount = snapshot.users.filter(
    (u) => computeDelegationReadiness(u).afconEligible
  ).length;
  const fifaReadyCount = snapshot.users.filter(
    (u) => computeDelegationReadiness(u).fifaEligible
  ).length;

  const validTickets = snapshot.tickets.filter((t) => t.status === 'valid');
  const effectiveTicket =
    ticketToScan && validTickets.some((t) => t.ticketId === ticketToScan)
      ? ticketToScan
      : validTickets[0]?.ticketId || '';

  const handleVerifyGate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTicket || !session) return;
    setScanning(true);
    try {
      await recordGateCheckIn({
        ticketId: effectiveTicket,
        gateName,
        pointsToAward: Number(pointsAward) || 120,
        verifiedByAdminUid: session.adminId,
      });
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Fan Loyalty &amp; International Delegation Rankings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Verified turnstile attendance earns loyalty points for Bronze, Silver, and Gold/VIP
          tiers—determining Black Stars AFCON and FIFA World Cup supporter delegation eligibility.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiBentoCard
          label="Gold/VIP Tier Fans"
          value={String(goldCount)}
          hint={`${silverCount} Silver tier supporters`}
          icon={Crown}
          accent="amber"
          trend="1,000+ pts"
        />
        <KpiBentoCard
          label="AFCON Delegation Ready"
          value={String(afconReadyCount)}
          hint="Score ≥ 70% & clean conduct"
          icon={Trophy}
          accent="emerald"
        />
        <KpiBentoCard
          label="FIFA World Cup Ready"
          value={String(fifaReadyCount)}
          hint="Gold/VIP & Score ≥ 80%"
          icon={Globe}
          accent="indigo"
        />
        <KpiBentoCard
          label="Verified Gate Scans"
          value={String(snapshot.attendance_logs.length)}
          hint="Attendance logs recorded"
          icon={QrCode}
          accent="rose"
        />
      </div>

      {/* Gate Verification + Tier Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <BentoCard
          className="lg:col-span-5"
          title="Stadium Gate Check-In &amp; Loyalty Award"
          subtitle="Simulates turnstile scan, logs attendance, and recalculates tier standing"
          action={
            <StatusBadge
              tone={permissions.canVerifyGate ? 'emerald' : 'slate'}
              onClick={() => onNavigate?.('governance')}
              title="Inspect Gate Officer permissions"
            >
              {permissions.canVerifyGate ? 'Turnstile Active' : 'View Only'}
            </StatusBadge>
          }
        >
          {validTickets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-5 text-center text-xs text-slate-500">
              No valid un-scanned tickets left. Issue a new ticket in Matches &amp; Moderation.
            </div>
          ) : (
            <form onSubmit={handleVerifyGate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Valid Ticket QR
                </label>
                <select
                  value={effectiveTicket}
                  onChange={(e) => setTicketToScan(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {validTickets.map((t) => (
                    <option key={t.ticketId} value={t.ticketId}>
                      {t.ticketId} — {t.occupantName} ({t.seatId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Gate / Turnstile
                  </label>
                  <select
                    value={gateName}
                    onChange={(e) => setGateName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="North Gate A">North Gate A</option>
                    <option value="South Gate B">South Gate B</option>
                    <option value="East Turnstile 2">East Turnstile 2</option>
                    <option value="VIP Presidential Gate">VIP Presidential Gate</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Points Award
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={500}
                    step={10}
                    value={pointsAward}
                    onChange={(e) => setPointsAward(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={!permissions.canVerifyGate || scanning}
                className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-2.5 text-xs inline-flex items-center justify-center gap-2 transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                {scanning ? 'Processing Scan...' : 'Verify Gate Entry & Update Tier'}
              </button>
            </form>
          )}
        </BentoCard>

        <BentoCard
          className="lg:col-span-7"
          title="Recent Verified Gate Attendance Logs"
          subtitle="Immutable turnstile scans bound to supporter Ghana Cards"
        >
          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {snapshot.attendance_logs.map((log) => (
              <div
                key={log.logId}
                className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {log.logId}
                    </span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {log.occupantName}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ticket {log.ticketId} • Seat {log.seatId} • {log.gateName} •{' '}
                    <span className="font-mono">{log.occupantGhanaCard}</span>
                  </p>
                </div>
                <div className="text-right">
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

      {/* Ranked Leaderboard */}
      <BentoCard
        title="Supporter Loyalty &amp; International Delegation Leaderboard"
        subtitle="Ranked by verified attendance points, Ghana Card identity, and disciplinary standing"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search name or Ghana Card..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <select
              aria-label="Filter by loyalty tier"
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'ALL' | LoyaltyTier)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All Tiers</option>
              <option value="Gold/VIP">Gold/VIP (1,000+)</option>
              <option value="Silver">Silver (400–999)</option>
              <option value="Bronze">Bronze (&lt;400)</option>
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-3">Rank</th>
                <th className="py-3 px-3">Supporter &amp; Ghana Card</th>
                <th className="py-3 px-3">Club</th>
                <th className="py-3 px-3">Matches</th>
                <th className="py-3 px-3">Points &amp; Tier</th>
                <th className="py-3 px-3">AFCON Readiness</th>
                <th className="py-3 px-3">FIFA World Cup</th>
                <th className="py-3 px-3">Conduct</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {rankedSupporters.map((user, index) => {
                const club = snapshot.clubs.find((c) => c.clubId === user.supportedClubId);
                const readiness = computeDelegationReadiness(user);
                return (
                  <tr
                    key={user.uid}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-3 font-bold text-slate-700 dark:text-slate-200">
                      #{index + 1}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900 dark:text-white">{user.fullName}</p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {user.ghanaCardId} • {user.phone}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      {club ? (
                        <div className="inline-flex items-center gap-1.5">
                          <img
                            src={club.crestAsset}
                            alt={club.shortCode}
                            className="w-5 h-5 object-contain"
                          />
                          <span className="font-semibold">{club.shortCode}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-3 font-semibold">{user.totalMatchesAttended}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {user.loyaltyPoints.toLocaleString()}
                        </span>
                        <StatusBadge
                          tone={
                            user.loyaltyTier === 'Gold/VIP'
                              ? 'amber'
                              : user.loyaltyTier === 'Silver'
                                ? 'indigo'
                                : 'slate'
                          }
                        >
                          <Award className="w-3 h-3" />
                          {user.loyaltyTier}
                        </StatusBadge>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              readiness.afconEligible ? 'bg-emerald-500' : 'bg-amber-400'
                            }`}
                            style={{ width: `${readiness.afconScore}%` }}
                          />
                        </div>
                        <span className="font-semibold">{readiness.afconScore}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              readiness.fifaEligible ? 'bg-indigo-500' : 'bg-slate-400'
                            }`}
                            style={{ width: `${readiness.fifaWorldCupScore}%` }}
                          />
                        </div>
                        <span className="font-semibold">{readiness.fifaWorldCupScore}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge
                        tone={user.accountStatus === 'flagged' ? 'rose' : 'emerald'}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {user.accountStatus === 'flagged' ? 'Flagged' : 'Clean'}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </BentoCard>
    </div>
  );
};
