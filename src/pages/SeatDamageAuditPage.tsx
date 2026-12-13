import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Flag,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { BentoCard, StatusBadge } from '../components/BentoCard';
import type { DashboardPageKey, OverviewSubTabKey } from '../components/LayoutShell';
import { useAuth } from '../context/AuthContext';
import { useTicketing } from '../context/TicketingContext';
import type { IncidentSeverity, IncidentTaxStatus } from '../types/ticketing';
import { formatDateTime, formatGHS } from '../utils/formatters';

export const SeatDamageAuditPage: React.FC<{
  onNavigate?: (page: DashboardPageKey, overviewTab?: OverviewSubTabKey) => void;
}> = ({ onNavigate }) => {
  const { snapshot, auditDamagedSeat, moderateRecord } = useTicketing();
  const { session, permissions } = useAuth();

  const [selectedMatchId, setSelectedMatchId] = useState('');
  const [seatSearch, setSeatSearch] = useState('');
  const [selectedSeatId, setSelectedSeatId] = useState('');
  const [repairCostGHS, setRepairCostGHS] = useState('450');
  const [severity, setSeverity] = useState<IncidentSeverity>('moderate');
  const [damageDescription, setDamageDescription] = useState('');
  const [flagOccupantTicket, setFlagOccupantTicket] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const matchList = snapshot?.matches || [];
  const activeMatchId =
    selectedMatchId && matchList.some((m) => m.matchId === selectedMatchId)
      ? selectedMatchId
      : matchList[0]?.matchId || '';

  const filteredSeats = useMemo(() => {
    if (!snapshot) return [];
    const q = seatSearch.trim().toLowerCase();
    return snapshot.seats.filter((s) => {
      if (s.matchId !== activeMatchId) return false;
      if (!q) return true;
      if (
        s.seatId.toLowerCase().includes(q) ||
        s.standName.toLowerCase().includes(q)
      ) {
        return true;
      }
      const seatTicket = snapshot.tickets.find(
        (t) => t.matchId === activeMatchId && t.seatId === s.seatId
      );
      if (!seatTicket) return false;
      return (
        seatTicket.occupantName.toLowerCase().includes(q) ||
        seatTicket.occupantGhanaCard.toLowerCase().includes(q) ||
        (seatTicket.guardianGhanaCard?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [snapshot, activeMatchId, seatSearch]);

  const activeSeatId =
    selectedSeatId && filteredSeats.some((s) => s.seatId === selectedSeatId)
      ? selectedSeatId
      : filteredSeats[0]?.seatId || '';

  const resolution = useMemo(() => {
    if (!snapshot || !activeSeatId) return null;
    const seat = snapshot.seats.find(
      (s) => s.matchId === activeMatchId && s.seatId === activeSeatId
    );
    if (!seat) return null;
    const ticket =
      snapshot.tickets.find(
        (t) => t.matchId === activeMatchId && t.seatId === activeSeatId
      ) || null;
    const buyer = ticket
      ? snapshot.users.find((u) => u.uid === ticket.buyerUid) || null
      : null;
    const club =
      snapshot.clubs.find(
        (c) => c.clubId === (ticket?.supportedClubId || seat.assignedClubId)
      ) || null;

    return { seat, ticket, buyer, club };
  }, [snapshot, activeMatchId, activeSeatId]);

  if (!snapshot) return null;

  const handleAuditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMatchId || !activeSeatId) return;
    setSubmitting(true);
    try {
      await auditDamagedSeat({
        matchId: activeMatchId,
        seatId: activeSeatId,
        damageDescription,
        repairCostGHS: Number(repairCostGHS),
        severity,
        flagOccupantTicket,
        reportedBy: session?.fullName || 'Discipline Auditor',
      });
      setDamageDescription('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTaxStatus = async (incidentId: string, taxStatus: IncidentTaxStatus) => {
    await moderateRecord({
      collection: 'seat_incidents',
      recordId: incidentId,
      patch: { taxStatus },
      reason: `Incident tax status updated to ${taxStatus}`,
      moderatedBy: session?.fullName || 'Discipline Auditor',
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          End-of-Day Seat Damage Audit &amp; Club Taxation
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Inspect any damaged <code className="font-mono text-xs">seatId</code>, resolve the
          identity-bound adult or guardian-linked minor, flag the ticket/account, and tax the
          responsible club in GH₵.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Seat Lookup & Identity Resolution */}
        <BentoCard
          className="lg:col-span-6"
          title="1. Seat &amp; Identity Lookup"
          subtitle="Select a match and seatId to trace the bound occupant &amp; club stand"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Match Fixture
                </label>
                <select
                  value={activeMatchId}
                  onChange={(e) => setSelectedMatchId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {snapshot.matches.map((m) => {
                    const home =
                      snapshot.clubs.find((c) => c.clubId === m.homeClubId)?.shortCode || 'HOME';
                    const away =
                      snapshot.clubs.find((c) => c.clubId === m.awayClubId)?.shortCode || 'AWAY';
                    return (
                      <option key={m.matchId} value={m.matchId}>
                        {home} vs {away} — {m.venue}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Search Seat, Stand, Occupant or Ghana Card
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="e.g. ACC-NR-A-02, Kwame, GHA-..."
                    value={seatSearch}
                    onChange={(e) => setSeatSearch(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Seat Picker Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredSeats.map((seat) => {
                const isSelected = seat.seatId === activeSeatId;
                const seatTicket = snapshot.tickets.find(
                  (t) => t.matchId === activeMatchId && t.seatId === seat.seatId
                );
                return (
                  <button
                    key={seat.seatId}
                    type="button"
                    onClick={() => setSelectedSeatId(seat.seatId)}
                    className={`rounded-2xl border p-2.5 text-left transition ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/50 ring-2 ring-emerald-500/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {seat.seatId}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          seatTicket?.status === 'flagged'
                            ? 'bg-rose-500'
                            : seat.status === 'sold'
                              ? 'bg-emerald-500'
                              : 'bg-slate-400'
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {seatTicket ? seatTicket.occupantName : `Unoccupied (${seat.status})`}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Identity Resolution Card */}
            {resolution && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {resolution.club && (
                      <img
                        src={resolution.club.crestAsset}
                        alt={resolution.club.clubName}
                        className="h-9 w-9 rounded-xl bg-white dark:bg-slate-900 p-1 object-contain border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {resolution.seat.seatId} • {resolution.seat.standName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Responsible Club:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {resolution.club?.clubName}
                        </strong>
                      </p>
                    </div>
                  </div>
                  {resolution.ticket ? (
                    <StatusBadge
                      tone={
                        resolution.ticket.status === 'flagged'
                          ? 'rose'
                          : resolution.ticket.occupantType === 'dependent'
                            ? 'amber'
                            : 'emerald'
                      }
                    >
                      {resolution.ticket.occupantType === 'dependent'
                        ? 'Minor (Guardian Bound)'
                        : 'Verified Adult'}
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="slate">Unassigned Seat</StatusBadge>
                  )}
                </div>

                {resolution.ticket ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div className="flex items-start gap-2">
                      <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">
                          Bound Occupant
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {resolution.ticket.occupantName}
                        </span>
                        <span className="block font-mono text-[11px] text-slate-500">
                          {resolution.ticket.occupantGhanaCard}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Users className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">
                          {resolution.ticket.occupantType === 'dependent'
                            ? 'Parent / Guardian Accountability'
                            : 'Ticket & Contact'}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {resolution.buyer?.fullName || 'Unknown Buyer'} (
                          {resolution.ticket.occupantPhone})
                        </span>
                        <span className="block font-mono text-[11px] text-slate-500">
                          {resolution.ticket.occupantType === 'dependent'
                            ? `Guardian Card: ${resolution.ticket.guardianGhanaCard || resolution.buyer?.ghanaCardId}`
                            : `Ticket: ${resolution.ticket.ticketId} (${resolution.ticket.status})`}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-700">
                    No supporter ticket is bound to this seat. Damage repair tax will still be
                    assessed against <strong>{resolution.club?.clubName}</strong> under stand
                    liability rules.
                  </p>
                )}
              </div>
            )}
          </div>
        </BentoCard>

        {/* Right: Log Incident & Tax Club */}
        <BentoCard
          className="lg:col-span-6"
          title="2. Assess Damage &amp; Tax Club Revenue"
          subtitle="Logs incident, optionally flags ticket/account, and adds GH₵ penalty to club ledger"
          action={
            <StatusBadge
              tone={permissions.canAuditDamage ? 'rose' : 'slate'}
              onClick={() => onNavigate?.('governance')}
              title="Inspect Auditor role & permissions"
            >
              {permissions.canAuditDamage ? 'Auditor Active' : 'Read Only'}
            </StatusBadge>
          }
        >
          <form onSubmit={handleAuditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Repair Cost Penalty (GH₵)
                </label>
                <input
                  type="number"
                  min={10}
                  step="10"
                  required
                  value={repairCostGHS}
                  onChange={(e) => setRepairCostGHS(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Damage Severity
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="minor">Minor (Cosmetic / Armrest)</option>
                  <option value="moderate">Moderate (Seat Shell / Hinge)</option>
                  <option value="severe">Severe (Full Seat / Barrier Destruction)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                End-of-Day Inspection Notes
              </label>
              <textarea
                rows={3}
                required
                placeholder="Describe physical seat or stand damage observed during post-match sweep..."
                value={damageDescription}
                onChange={(e) => setDamageDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={flagOccupantTicket}
                onChange={(e) => setFlagOccupantTicket(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-rose-400 text-rose-600 focus:ring-rose-500"
              />
              <span className="text-xs text-rose-900 dark:text-rose-200">
                <strong>Flag bound ticket &amp; supporter/guardian account</strong> (blocks future
                AFCON / FIFA World Cup delegation eligibility pending clearance).
              </span>
            </label>

            <button
              type="submit"
              disabled={!permissions.canAuditDamage || !activeSeatId || submitting}
              className="w-full rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <Wrench className="w-4 h-4" />
              {submitting
                ? 'Assessing Club Tax...'
                : `Log Incident & Tax ${resolution?.club?.shortCode || 'Club'} (${formatGHS(Number(repairCostGHS || 0))})`}
            </button>
          </form>
        </BentoCard>
      </div>

      {/* Incident History Ledger */}
      <BentoCard
        title="Audited Seat Damage Incidents"
        subtitle="Complete audit trail linking damaged seats, Ghana Card occupants, and club revenue taxes"
      >
        <div className="space-y-3">
          {snapshot.seat_incidents.map((inc) => {
            const club = snapshot.clubs.find((c) => c.clubId === inc.responsibleClubId);
            return (
              <div
                key={inc.incidentId}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {inc.incidentId}
                    </span>
                    <StatusBadge tone="indigo">{inc.seatId}</StatusBadge>
                    <StatusBadge
                      tone={
                        inc.severity === 'severe'
                          ? 'rose'
                          : inc.severity === 'moderate'
                            ? 'amber'
                            : 'slate'
                      }
                    >
                      <AlertOctagon className="w-3 h-3" />
                      {inc.severity}
                    </StatusBadge>
                    {inc.ticketFlagged && (
                      <StatusBadge
                        tone="rose"
                        onClick={() => onNavigate?.('moderation')}
                        title="Review flagged ticket & supporter account in Moderation"
                      >
                        <Flag className="w-3 h-3" />
                        Account Flagged
                      </StatusBadge>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {inc.damageDescription}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Occupant: <strong>{inc.occupantName}</strong> ({inc.occupantGhanaCard})
                    {inc.guardianGhanaCard && (
                      <> • Guardian: <span className="font-mono">{inc.guardianGhanaCard}</span></>
                    )}
                    {' • '}Stand: {inc.standName} ({club?.clubName}) • {formatDateTime(inc.reportedAt)}
                  </p>
                </div>

                <div className="flex flex-col sm:items-end gap-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-500" />
                    <span className="text-base font-bold text-rose-600 dark:text-rose-400">
                      {formatGHS(inc.repairCostGHS)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Tax status for ${inc.incidentId}`}
                      disabled={!permissions.canModerateRecords}
                      value={inc.taxStatus}
                      onChange={(e) =>
                        void handleUpdateTaxStatus(inc.incidentId, e.target.value as IncidentTaxStatus)
                      }
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <option value="assessed">Assessed (Owed)</option>
                      <option value="deducted">Deducted from Revenue</option>
                      <option value="disputed">Disputed</option>
                      <option value="waived">Waived</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </BentoCard>
    </div>
  );
};
