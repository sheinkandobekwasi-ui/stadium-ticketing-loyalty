import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  CreditCard,
  Download,
  Flag,
  Pencil,
  Printer,
  QrCode,
  ShieldCheck,
  TicketPlus,
  Users,
} from 'lucide-react';
import { BentoCard, StatusBadge } from '../components/BentoCard';
import {
  BuyerGuardianCombobox,
  type BuyerGuardianSelection,
} from '../components/BuyerGuardianCombobox';
import { ClubLogoUploader } from '../components/ClubLogoUploader';
import { EditTicketModal } from '../components/EditTicketModal';
import { QrCodeSvg } from '../components/QrCodeSvg';
import { TicketPassModal } from '../components/TicketPassModal';
import { useAuth } from '../context/AuthContext';
import { useTicketing } from '../context/TicketingContext';
import type {
  MatchStatus,
  OccupantType,
  PaymentChannel,
  SupporterIdentityMatch,
  TicketStatus,
} from '../types/ticketing';
import { formatDateTime, formatGHS } from '../utils/formatters';
import { findSupporterMatchByIdentity } from '../utils/identitySync';
import { buildTicketQrPayload } from '../utils/qrCodeGenerator';
import { downloadTicketPassPng } from '../utils/ticketExport';

export const ModerationPage: React.FC = () => {
  const {
    snapshot,
    createMatch,
    issueTicket,
    updateTicket,
    moderateRecord,
    notify,
  } = useTicketing();
  const { session, permissions } = useAuth();

  // Schedule Match state
  const [homeClubId, setHomeClubId] = useState('club-aho');
  const [awayClubId, setAwayClubId] = useState('club-dreams');
  const [venue, setVenue] = useState('Accra Sports Stadium');
  const [matchDate, setMatchDate] = useState('2026-12-20T15:00');
  const [basePriceGHS, setBasePriceGHS] = useState('70');

  // Issue Identity-Bound Ticket state
  const [ticketMatchId, setTicketMatchId] = useState('');
  const [ticketSeatId, setTicketSeatId] = useState('');
  const [buyerSelection, setBuyerSelection] = useState<BuyerGuardianSelection>({
    buyerName: '',
  });
  const [buyerCustomLocked, setBuyerCustomLocked] = useState(false);
  const [dismissedMatchKey, setDismissedMatchKey] = useState<string | null>(null);
  const [occupantType, setOccupantType] = useState<OccupantType>('adult');
  const [occupantName, setOccupantName] = useState('');
  const [occupantGhanaCard, setOccupantGhanaCard] = useState('');
  const [guardianGhanaCardInput, setGuardianGhanaCardInput] = useState('');
  const [occupantPhone, setOccupantPhone] = useState('');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('momo');

  // Ticket Filter, Edit Modal & Pass Modal state
  const [ticketFilter, setTicketFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null);
  const [passTicketId, setPassTicketId] = useState<string | null>(null);

  const availableSeatsForMatch = useMemo(() => {
    if (!snapshot) return [];
    const targetMatch = ticketMatchId || snapshot.matches[0]?.matchId || '';
    return snapshot.seats.filter(
      (s) => s.matchId === targetMatch && s.status === 'available'
    );
  }, [snapshot, ticketMatchId]);

  // Auto-detect matching supporter/ticket record whenever Ghana Card ID or phone is typed
  const identityMatch = useMemo(() => {
    if (!snapshot) return null;
    const cardToCheck =
      occupantType === 'dependent' ? guardianGhanaCardInput : occupantGhanaCard;
    return findSupporterMatchByIdentity(snapshot.users, snapshot.tickets, {
      ghanaCardId: cardToCheck,
      phone: occupantPhone,
    });
  }, [snapshot, occupantType, guardianGhanaCardInput, occupantGhanaCard, occupantPhone]);

  if (!snapshot) return null;

  const activeTicketMatchId = ticketMatchId || snapshot.matches[0]?.matchId || '';
  const effectiveSeatId =
    ticketSeatId && availableSeatsForMatch.some((s) => s.seatId === ticketSeatId)
      ? ticketSeatId
      : availableSeatsForMatch[0]?.seatId || '';

  const selectedSeatObj = availableSeatsForMatch.find((s) => s.seatId === effectiveSeatId);

  const compliantClubs = snapshot.clubs.filter((c) => c.agreedToLiability);

  const activeMatchKey = identityMatch
    ? `${identityMatch.matchedBy}:${identityMatch.ghanaCardId}:${identityMatch.phone}`
    : null;
  const visibleAutoSyncMatch =
    identityMatch && activeMatchKey !== dismissedMatchKey ? identityMatch : null;

  const applyIdentityAutoSync = (
    nextCard: string,
    nextPhone: string,
    nextType: OccupantType = occupantType
  ) => {
    const match = findSupporterMatchByIdentity(snapshot.users, snapshot.tickets, {
      ghanaCardId: nextCard,
      phone: nextPhone,
    });
    if (!match) {
      setDismissedMatchKey(null);
      return;
    }
    // Automatically sync Buyer / Guardian when not locked to a different custom name
    if (!buyerCustomLocked || !buyerSelection.buyerName.trim()) {
      setBuyerSelection({
        buyerUid: match.uid,
        buyerName: match.fullName,
        buyerGhanaCard: match.ghanaCardId,
        buyerPhone: match.phone,
      });
      if (nextType === 'adult' && !occupantName.trim()) {
        setOccupantName(match.fullName);
      }
      if (nextType === 'dependent') {
        setGuardianGhanaCardInput(match.ghanaCardId);
      }
    }
  };

  const handleBuyerComboboxChange = (next: BuyerGuardianSelection) => {
    setBuyerSelection(next);
    setDismissedMatchKey(null);
    if (next.buyerUid) {
      setBuyerCustomLocked(false);
      if (next.buyerPhone) setOccupantPhone(next.buyerPhone);
      if (next.buyerGhanaCard) {
        if (occupantType === 'dependent') {
          setGuardianGhanaCardInput(next.buyerGhanaCard);
        } else {
          setOccupantGhanaCard(next.buyerGhanaCard);
        }
      }
      if (occupantType === 'adult') {
        setOccupantName(next.buyerName);
      }
    } else {
      setBuyerCustomLocked(Boolean(next.buyerName.trim()));
    }
  };

  const handleAcceptAutoSync = (match: SupporterIdentityMatch) => {
    setBuyerCustomLocked(false);
    setBuyerSelection({
      buyerUid: match.uid,
      buyerName: match.fullName,
      buyerGhanaCard: match.ghanaCardId,
      buyerPhone: match.phone,
    });
    if (match.phone) setOccupantPhone(match.phone);
    if (occupantType === 'dependent') {
      setGuardianGhanaCardInput(match.ghanaCardId);
    } else {
      if (!occupantGhanaCard.trim()) setOccupantGhanaCard(match.ghanaCardId);
      if (!occupantName.trim()) setOccupantName(match.fullName);
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const home = snapshot.clubs.find((c) => c.clubId === homeClubId);
    const away = snapshot.clubs.find((c) => c.clubId === awayClubId);
    await createMatch({
      homeClubId,
      awayClubId,
      venue,
      matchDate: new Date(matchDate).toISOString(),
      basePriceGHS: Number(basePriceGHS),
      homeStandName: home?.designatedStand || 'Home Stand',
      awayStandName: away?.designatedStand || 'Away Stand',
    });
  };

  const handleIssueTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeatObj) return;
    const issued = await issueTicket({
      matchId: activeTicketMatchId,
      seatId: selectedSeatObj.seatId,
      buyerUid: buyerSelection.buyerUid,
      buyerName: buyerSelection.buyerName,
      buyerGhanaCard:
        occupantType === 'dependent'
          ? guardianGhanaCardInput.trim() || buyerSelection.buyerGhanaCard
          : occupantGhanaCard.trim() || buyerSelection.buyerGhanaCard,
      buyerPhone: occupantPhone.trim() || buyerSelection.buyerPhone,
      occupantType,
      occupantName,
      occupantGhanaCard:
        occupantType === 'dependent' ? guardianGhanaCardInput : occupantGhanaCard,
      occupantPhone,
      supportedClubId: selectedSeatObj.assignedClubId,
      paymentChannel,
    });
    setOccupantName('');
    setOccupantGhanaCard('');
    setBuyerCustomLocked(false);
    setDismissedMatchKey(null);
    setPassTicketId(issued.ticketId);
  };

  const filteredTickets = snapshot.tickets.filter(
    (t) => ticketFilter === 'ALL' || t.status === ticketFilter
  );

  const editingTicket = editingTicketId
    ? snapshot.tickets.find((t) => t.ticketId === editingTicketId) || null
    : null;

  const passTicket = passTicketId
    ? snapshot.tickets.find((t) => t.ticketId === passTicketId) || null
    : null;

  const buildTicketContext = (t: (typeof snapshot.tickets)[number]) => {
    const match = snapshot.matches.find((m) => m.matchId === t.matchId);
    const seat = snapshot.seats.find(
      (s) => s.matchId === t.matchId && s.seatId === t.seatId
    );
    const supportedClub = snapshot.clubs.find(
      (c) => c.clubId === t.supportedClubId
    );
    const homeClub = match
      ? snapshot.clubs.find((c) => c.clubId === match.homeClubId)
      : undefined;
    const awayClub = match
      ? snapshot.clubs.find((c) => c.clubId === match.awayClubId)
      : undefined;
    const buyer = snapshot.users.find((u) => u.uid === t.buyerUid);
    return { ticket: t, match, seat, supportedClub, homeClub, awayClub, buyer };
  };

  return (
    <>
    <div className={passTicket ? 'space-y-6 print:hidden' : 'space-y-6'}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Matches, Identity-Bound Tickets &amp; Record Moderation
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Schedule compliant fixtures in GH₵, issue adult or dependent-bound tickets, inspect MoMo
          transactions, and moderate statuses safely.
        </p>
      </div>

      {/* Top Forms: Schedule Match + Issue Ticket */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <BentoCard
          className="lg:col-span-6"
          title="Schedule Match &amp; GH₵ Pricing"
          subtitle="Only liability-signed clubs can participate; auto-seeds segregated stands"
          action={<CalendarPlus className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
        >
          <form onSubmit={handleCreateMatch} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Home Club
                </label>
                <select
                  value={homeClubId}
                  onChange={(e) => setHomeClubId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {compliantClubs.map((c) => (
                    <option key={c.clubId} value={c.clubId}>
                      {c.clubName} ({c.designatedStand})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Away Club
                </label>
                <select
                  value={awayClubId}
                  onChange={(e) => setAwayClubId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {compliantClubs.map((c) => (
                    <option key={c.clubId} value={c.clubId}>
                      {c.clubName} ({c.designatedStand})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Stadium Venue
                </label>
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Base Price (GH₵)
                </label>
                <input
                  type="number"
                  min={10}
                  step={5}
                  required
                  value={basePriceGHS}
                  onChange={(e) => setBasePriceGHS(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kickoff Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={matchDate}
                onChange={(e) => setMatchDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={!permissions.canModerateRecords}
              className="w-full rounded-2xl bg-slate-900 dark:bg-emerald-600 hover:opacity-95 disabled:opacity-50 text-white font-semibold py-2.5 text-xs transition"
            >
              Schedule Fixture &amp; Generate Segregated Seats
            </button>
          </form>
        </BentoCard>

        {/* Issue Identity-Bound Ticket */}
        <BentoCard
          className="lg:col-span-6"
          title="Issue Identity-Bound Ticket (Adult / Dependent)"
          subtitle="Binds an available seat to a verified adult Ghana Card or parent/guardian account"
          action={<TicketPlus className="w-5 h-5 text-amber-500" />}
        >
          <form onSubmit={handleIssueTicket} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fixture
                </label>
                <select
                  value={activeTicketMatchId}
                  onChange={(e) => setTicketMatchId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {snapshot.matches.map((m) => {
                    const home =
                      snapshot.clubs.find((c) => c.clubId === m.homeClubId)?.shortCode || 'HOME';
                    const away =
                      snapshot.clubs.find((c) => c.clubId === m.awayClubId)?.shortCode || 'AWAY';
                    return (
                      <option key={m.matchId} value={m.matchId}>
                        {home} vs {away} ({formatGHS(m.basePriceGHS)})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Available Segregated Seat
                </label>
                <select
                  value={effectiveSeatId}
                  onChange={(e) => setTicketSeatId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {availableSeatsForMatch.length === 0 ? (
                    <option value="">No open seats in this fixture</option>
                  ) : (
                    availableSeatsForMatch.map((s) => (
                      <option key={s.seatId} value={s.seatId}>
                        {s.seatId} — {s.standName}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Buyer / Guardian
                </label>
                <BuyerGuardianCombobox
                  users={snapshot.users}
                  tickets={snapshot.tickets}
                  value={buyerSelection}
                  onChange={handleBuyerComboboxChange}
                  autoSyncSuggestion={visibleAutoSyncMatch}
                  onAcceptAutoSync={handleAcceptAutoSync}
                  onDismissAutoSync={() => setDismissedMatchKey(activeMatchKey)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Occupant Type
                </label>
                <select
                  value={occupantType}
                  onChange={(e) => {
                    const nextType = e.target.value as OccupantType;
                    setOccupantType(nextType);
                    if (nextType === 'dependent' && buyerSelection.buyerGhanaCard) {
                      setGuardianGhanaCardInput(buyerSelection.buyerGhanaCard);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="adult">Adult (Ghana Card)</option>
                  <option value="dependent">Dependent Minor (&lt;15)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Channel
                </label>
                <select
                  value={paymentChannel}
                  onChange={(e) => setPaymentChannel(e.target.value as PaymentChannel)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="momo">MTN / Telecel MoMo</option>
                  <option value="card">Visa / Mastercard</option>
                  <option value="bank">GhIPSS Bank</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Occupant Name
                </label>
                <input
                  type="text"
                  required
                  placeholder={occupantType === 'dependent' ? 'Minor Full Name' : 'Adult Full Name'}
                  value={occupantName}
                  onChange={(e) => setOccupantName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {occupantType === 'dependent' ? 'Guardian Ghana Card' : 'Occupant Ghana Card'}
                </label>
                <input
                  type="text"
                  required
                  placeholder="GHA-123456789-0"
                  value={occupantType === 'dependent' ? guardianGhanaCardInput : occupantGhanaCard}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (occupantType === 'dependent') {
                      setGuardianGhanaCardInput(nextVal);
                      applyIdentityAutoSync(nextVal, occupantPhone, 'dependent');
                    } else {
                      setOccupantGhanaCard(nextVal);
                      applyIdentityAutoSync(nextVal, occupantPhone, 'adult');
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
                {occupantType === 'dependent' && (
                  <p className="mt-1 text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    Minor ID: DEP-UNDER15-{guardianGhanaCardInput.trim() || 'GUARDIAN'}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Phone
                </label>
                <input
                  type="text"
                  required
                  placeholder="+233 24 000 0000"
                  value={occupantPhone}
                  onChange={(e) => {
                    const nextPhone = e.target.value;
                    setOccupantPhone(nextPhone);
                    const cardToCheck =
                      occupantType === 'dependent' ? guardianGhanaCardInput : occupantGhanaCard;
                    applyIdentityAutoSync(cardToCheck, nextPhone, occupantType);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!permissions.canModerateRecords || !selectedSeatObj}
              className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-2.5 text-xs transition"
            >
              Lock Seat &amp; Issue Identity-Bound Ticket
            </button>
          </form>
        </BentoCard>
      </div>

      {/* Matches Moderation List */}
      <BentoCard
        title="Match Fixtures &amp; GH₵ Price Moderation"
        subtitle="Update fixture statuses and base GH₵ ticket pricing with liability validation"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {snapshot.matches.map((match) => {
            const home = snapshot.clubs.find((c) => c.clubId === match.homeClubId);
            const away = snapshot.clubs.find((c) => c.clubId === match.awayClubId);
            return (
              <div
                key={match.matchId}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {home && (
                      <img
                        src={home.crestAsset}
                        alt={home.shortCode}
                        className="w-7 h-7 rounded-lg object-contain bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <span className="text-xs font-bold truncate">
                      {home?.shortCode} vs {away?.shortCode}
                    </span>
                    {away && (
                      <img
                        src={away.crestAsset}
                        alt={away.shortCode}
                        className="w-7 h-7 rounded-lg object-contain bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700"
                      />
                    )}
                  </div>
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
                  >
                    {match.status}
                  </StatusBadge>
                </div>

                {/* Local Club Logo Uploaders for Teams Playing */}
                <div className="flex flex-wrap items-center gap-2">
                  {home && (
                    <ClubLogoUploader
                      compact
                      value={home.crestAsset}
                      bucketKey={home.clubId}
                      clubLabel={`${home.shortCode} Crest`}
                      disabled={!permissions.canModerateRecords && !permissions.canManageClubs}
                      onChange={async (dataUrl) => {
                        await moderateRecord({
                          collection: 'clubs',
                          recordId: home.clubId,
                          patch: { crestAsset: dataUrl },
                          reason: `Updated local club crest for ${home.clubName}`,
                          moderatedBy: session?.fullName || 'Admin',
                        });
                        notify('success', `Saved local logo for ${home.clubName}.`);
                      }}
                    />
                  )}
                  {away && (
                    <ClubLogoUploader
                      compact
                      value={away.crestAsset}
                      bucketKey={away.clubId}
                      clubLabel={`${away.shortCode} Crest`}
                      disabled={!permissions.canModerateRecords && !permissions.canManageClubs}
                      onChange={async (dataUrl) => {
                        await moderateRecord({
                          collection: 'clubs',
                          recordId: away.clubId,
                          patch: { crestAsset: dataUrl },
                          reason: `Updated local club crest for ${away.clubName}`,
                          moderatedBy: session?.fullName || 'Admin',
                        });
                        notify('success', `Saved local logo for ${away.clubName}.`);
                      }}
                    />
                  )}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                  <p className="font-semibold">{match.venue}</p>
                  <p>{formatDateTime(match.matchDate)}</p>
                  <p className="font-bold text-emerald-600 dark:text-emerald-400">
                    Base Price: {formatGHS(match.basePriceGHS)}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <select
                    aria-label={`Status for ${match.matchId}`}
                    disabled={!permissions.canModerateRecords}
                    value={match.status}
                    onChange={(e) =>
                      void moderateRecord({
                        collection: 'matches',
                        recordId: match.matchId,
                        patch: { status: e.target.value as MatchStatus },
                        reason: `Match status updated to ${e.target.value}`,
                        moderatedBy: session?.fullName || 'Admin',
                      })
                    }
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="live">Live Matchday</option>
                    <option value="completed">Completed</option>
                    <option value="postponed">Postponed</option>
                  </select>
                  <button
                    type="button"
                    disabled={!permissions.canModerateRecords}
                    onClick={() =>
                      void moderateRecord({
                        collection: 'matches',
                        recordId: match.matchId,
                        patch: { basePriceGHS: match.basePriceGHS + 10 },
                        reason: `Adjusted base price +GH₵ 10`,
                        moderatedBy: session?.fullName || 'Admin',
                      })
                    }
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    +GH₵ 10
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </BentoCard>

      {/* Identity-Bound Tickets & Moderation */}
      <BentoCard
        title="Identity-Bound Tickets &amp; Occupant Moderation"
        subtitle="Inspect adult Ghana Card &amp; minor guardian bindings; edit details or flag/clear tickets"
        action={
          <select
            aria-label="Filter tickets"
            value={ticketFilter}
            onChange={(e) => setTicketFilter(e.target.value as 'ALL' | TicketStatus)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Tickets ({snapshot.tickets.length})</option>
            <option value="valid">Valid</option>
            <option value="used">Used (Gate Scanned)</option>
            <option value="flagged">Flagged</option>
          </select>
        }
      >
        <div className="space-y-2.5">
          {filteredTickets.map((ticket) => {
            const ctx = buildTicketContext(ticket);
            const qrPayload = buildTicketQrPayload(ticket);

            return (
              <div
                key={ticket.ticketId}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPassTicketId(ticket.ticketId)}
                    title="Open scannable QR Fan Pass to Print or Download"
                    className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white hover:border-emerald-400 transition shrink-0 shadow-sm"
                  >
                    <QrCodeSvg
                      value={qrPayload}
                      size={60}
                      title={`QR Code for ${ticket.ticketId}`}
                    />
                  </button>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {ticket.ticketId}
                      </span>
                      <StatusBadge tone="indigo">{ticket.seatId}</StatusBadge>
                      <StatusBadge
                        tone={ticket.occupantType === 'dependent' ? 'amber' : 'slate'}
                      >
                        {ticket.occupantType === 'dependent'
                          ? 'Dependent Minor'
                          : 'Adult Card'}
                      </StatusBadge>
                      <StatusBadge
                        tone={
                          ticket.status === 'flagged'
                            ? 'rose'
                            : ticket.status === 'used'
                              ? 'emerald'
                              : 'indigo'
                        }
                      >
                        {ticket.status}
                      </StatusBadge>
                    </div>

                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {ticket.occupantName} •{' '}
                      <span className="font-mono text-slate-500">
                        {ticket.occupantGhanaCard}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Club: <strong>{ctx.supportedClub?.clubName}</strong> • Buyer/Guardian:{' '}
                      {ctx.buyer?.fullName || ticket.occupantName} ({ticket.occupantPhone}) •{' '}
                      <span className="font-mono">{ticket.matchId}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPassTicketId(ticket.ticketId)}
                    className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <Printer className="w-3 h-3" />
                    Pass / Print
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadTicketPassPng(ctx)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <Download className="w-3 h-3" />
                    Download
                  </button>
                  <button
                    type="button"
                    disabled={!permissions.canModerateRecords}
                    onClick={() => setEditingTicketId(ticket.ticketId)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={!permissions.canModerateRecords}
                    onClick={() =>
                      void moderateRecord({
                        collection: 'tickets',
                        recordId: ticket.ticketId,
                        patch: {
                          status: ticket.status === 'flagged' ? 'valid' : 'flagged',
                        },
                        reason:
                          ticket.status === 'flagged'
                            ? 'Cleared ticket flag after review'
                            : 'Flagged ticket for moderation review',
                        moderatedBy: session?.fullName || 'Admin',
                      })
                    }
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 ${
                      ticket.status === 'flagged'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                    }`}
                  >
                    <Flag className="w-3 h-3" />
                    {ticket.status === 'flagged' ? 'Clear Flag' : 'Flag Ticket'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </BentoCard>

      {/* Bottom Row: Transactions + Supporter Account Moderation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <BentoCard
          className="lg:col-span-6"
          title="GH₵ Payment Transactions"
          subtitle="MoMo, card, and bank settlements"
          action={<CreditCard className="w-4 h-4 text-emerald-600" />}
        >
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {snapshot.transactions.map((txn) => {
              const buyer = snapshot.users.find((u) => u.uid === txn.buyerUid);
              return (
                <div
                  key={txn.transactionId}
                  className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {txn.transactionId} • {buyer?.fullName || txn.buyerUid}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {txn.seatIds.join(', ')} • Channel: {txn.paymentChannel.toUpperCase()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatGHS(txn.totalAmountGHS)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {formatDateTime(txn.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>

        <BentoCard
          className="lg:col-span-6"
          title="Supporter Account Conduct Moderation"
          subtitle="Reinstate or flag supporter Ghana Card accounts"
          action={<Users className="w-4 h-4 text-indigo-500" />}
        >
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {snapshot.users.map((u) => (
              <div
                key={u.uid}
                className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{u.fullName}</p>
                  <p className="font-mono text-[11px] text-slate-500">{u.ghanaCardId}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    tone={u.accountStatus === 'flagged' ? 'rose' : 'emerald'}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {u.accountStatus || 'active'}
                  </StatusBadge>
                  <button
                    type="button"
                    disabled={!permissions.canModerateRecords}
                    onClick={() =>
                      void moderateRecord({
                        collection: 'users',
                        recordId: u.uid,
                        patch: {
                          accountStatus:
                            u.accountStatus === 'flagged' ? 'active' : 'flagged',
                        },
                        reason: 'Admin conduct status toggle',
                        moderatedBy: session?.fullName || 'Admin',
                      })
                    }
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    {u.accountStatus === 'flagged' ? 'Reinstate' : 'Flag'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </BentoCard>
      </div>
    </div>

    {editingTicket && (
      <EditTicketModal
        ticket={editingTicket}
        buyer={snapshot.users.find((u) => u.uid === editingTicket.buyerUid)}
        match={snapshot.matches.find((m) => m.matchId === editingTicket.matchId)}
        seats={snapshot.seats}
        clubs={snapshot.clubs}
        onClose={() => setEditingTicketId(null)}
        onSave={async (input) => {
          await updateTicket(input);
        }}
      />
    )}

    {passTicket && (
      <TicketPassModal
        {...buildTicketContext(passTicket)}
        canEdit={permissions.canModerateRecords}
        onEdit={() => {
          setPassTicketId(null);
          setEditingTicketId(passTicket.ticketId);
        }}
        onClose={() => setPassTicketId(null)}
      />
    )}
    </>
  );
};
