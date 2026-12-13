import type {
  AttendanceLog,
  AuditDamagedSeatInput,
  ClubRecord,
  CreateMatchInput,
  GateCheckInInput,
  IssueIdentityTicketInput,
  MatchRecord,
  ModerateRecordInput,
  RegisterClubInput,
  RepositorySnapshot,
  SeatAuditHistoryRecord,
  SeatIncident,
  SupporterIdentityMatch,
  SupporterUser,
  TicketRecord,
  TransactionRecord,
  UpdateIssuedTicketInput,
} from '../types/ticketing';
import {
  findSupporterMatchByIdentity,
  normalizeGhanaCardId,
} from '../utils/identitySync';
import {
  buildSegregatedMatchSeats,
  computeLoyaltyTier,
  generateId,
  sortRepositorySnapshot,
} from './repositoryHelpers';
import { SEED_SNAPSHOT } from './seedData';
import type { TicketingWebRepository } from './ticketingWebRepository';

const STORAGE_KEY = 'bsg_ticketing_snapshot_v1';

function cloneData<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function isValidSnapshot(value: unknown): value is RepositorySnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RepositorySnapshot>;
  return (
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.clubs) &&
    Array.isArray(candidate.matches) &&
    Array.isArray(candidate.seats) &&
    Array.isArray(candidate.tickets) &&
    Array.isArray(candidate.transactions) &&
    Array.isArray(candidate.attendance_logs) &&
    Array.isArray(candidate.seat_incidents)
  );
}

/**
 * Browser-local persistence adapter (`localStorage`) for instant, zero-lockout
 * operation when `USE_FIREBASE = false`.
 */
export class LocalTicketingRepository implements TicketingWebRepository {
  private memoryFallback: RepositorySnapshot | null = null;

  private readSnapshot(): RepositorySnapshot {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidSnapshot(parsed)) {
          return sortRepositorySnapshot(parsed);
        }
      }
    } catch {
      if (this.memoryFallback) {
        return cloneData(this.memoryFallback);
      }
    }

    const seeded = sortRepositorySnapshot(cloneData(SEED_SNAPSHOT));
    this.writeSnapshot(seeded);
    return seeded;
  }

  private writeSnapshot(snapshot: RepositorySnapshot): RepositorySnapshot {
    const sorted = sortRepositorySnapshot(cloneData(snapshot));
    this.memoryFallback = sorted;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
    } catch {
      // Ignore storage quota errors and continue using memoryFallback
    }
    return sorted;
  }

  async getSnapshot(): Promise<RepositorySnapshot> {
    return this.readSnapshot();
  }

  async seedDemoFirestoreData(): Promise<RepositorySnapshot> {
    const seeded = sortRepositorySnapshot(cloneData(SEED_SNAPSHOT));
    return this.writeSnapshot(seeded);
  }

  async registerClubWithLiability(input: RegisterClubInput): Promise<ClubRecord> {
    const snapshot = this.readSnapshot();
    const clubName = input.clubName.trim();
    const shortCode = input.shortCode.trim().toUpperCase();
    const designatedStand = input.designatedStand.trim();

    if (!clubName || !shortCode || !designatedStand) {
      throw new Error('Club name, short code, and designated stand are required.');
    }

    if (!input.agreedToLiability) {
      throw new Error(
        'Binding Property-Damage Revenue-Taxing Agreement acceptance is mandatory before club activation.'
      );
    }

    const duplicate = snapshot.clubs.find(
      (c) =>
        c.shortCode.toUpperCase() === shortCode ||
        c.clubName.toLowerCase() === clubName.toLowerCase()
    );
    if (duplicate) {
      throw new Error(
        `Club "${duplicate.clubName}" (${duplicate.shortCode}) is already registered.`
      );
    }

    const newClub: ClubRecord = {
      clubId: `club-${shortCode.toLowerCase()}-${Date.now().toString().slice(-3)}`,
      clubName,
      shortCode,
      crestAsset: input.crestAsset || '/assets/brand-crest.svg',
      designatedStand,
      agreedToLiability: true,
      liabilityAcceptedAt: new Date().toISOString(),
      totalDamageTaxOwed: 0,
      totalTicketRevenueGHS: 0,
      primaryColor: input.primaryColor || '#006B3F',
      status: 'active',
    };

    snapshot.clubs.push(newClub);
    this.writeSnapshot(snapshot);
    return cloneData(newClub);
  }

  async auditDamagedSeat(input: AuditDamagedSeatInput): Promise<{
    incident: SeatIncident;
    updatedClub: ClubRecord;
    flaggedTicket: TicketRecord | null;
  }> {
    if (input.repairCostGHS <= 0 || Number.isNaN(input.repairCostGHS)) {
      throw new Error('Repair cost in GH₵ must be greater than zero.');
    }
    if (!input.damageDescription.trim()) {
      throw new Error('Please provide a clear damage assessment description.');
    }

    const snapshot = this.readSnapshot();
    const seat = snapshot.seats.find((s) => s.seatId === input.seatId);
    if (!seat) {
      throw new Error(`Seat ${input.seatId} was not found for match ${input.matchId}.`);
    }
    if (seat.matchId !== input.matchId) {
      throw new Error(`Seat ${input.seatId} belongs to a different match.`);
    }

    const boundTicket =
      snapshot.tickets.find(
        (t) => t.matchId === input.matchId && t.seatId === input.seatId
      ) || null;

    const responsibleClubId = boundTicket?.supportedClubId || seat.assignedClubId;
    const clubIndex = snapshot.clubs.findIndex((c) => c.clubId === responsibleClubId);
    if (clubIndex === -1) {
      throw new Error(`Responsible club ${responsibleClubId} not found.`);
    }
    const club = snapshot.clubs[clubIndex];

    const guardian = boundTicket
      ? snapshot.users.find((u) => u.uid === boundTicket.buyerUid) || null
      : null;

    const guardianGhanaCard =
      boundTicket?.occupantType === 'dependent'
        ? boundTicket.guardianGhanaCard || guardian?.ghanaCardId || 'UNKNOWN-GUARDIAN'
        : undefined;

    let flaggedTicket: TicketRecord | null = null;
    if (boundTicket && input.flagOccupantTicket) {
      boundTicket.status = 'flagged';
      flaggedTicket = cloneData(boundTicket);
      if (guardian) {
        guardian.accountStatus = 'flagged';
      }
    }

    const nextTaxOwed = Number(
      ((club.totalDamageTaxOwed || 0) + input.repairCostGHS).toFixed(2)
    );
    club.totalDamageTaxOwed = nextTaxOwed;

    const incident: SeatIncident = {
      incidentId: generateId('INC'),
      matchId: input.matchId,
      seatId: input.seatId,
      ticketId: boundTicket ? boundTicket.ticketId : null,
      responsibleClubId: club.clubId,
      standName: seat.standName,
      occupantUid: boundTicket ? boundTicket.buyerUid : null,
      occupantName: boundTicket
        ? boundTicket.occupantName
        : 'Unassigned / Open Stand Seat',
      occupantType: boundTicket ? boundTicket.occupantType : 'unassigned',
      occupantGhanaCard: boundTicket ? boundTicket.occupantGhanaCard : 'N/A',
      guardianGhanaCard,
      damageDescription: input.damageDescription.trim(),
      repairCostGHS: Number(input.repairCostGHS.toFixed(2)),
      severity: input.severity,
      taxStatus: 'assessed',
      ticketFlagged: Boolean(boundTicket && input.flagOccupantTicket),
      reportedAt: new Date().toISOString(),
      reportedBy: input.reportedBy || 'Discipline Auditor',
    };

    snapshot.seat_incidents.unshift(incident);
    this.writeSnapshot(snapshot);

    return {
      incident: cloneData(incident),
      updatedClub: cloneData(club),
      flaggedTicket,
    };
  }

  async recordGateCheckInAndLoyalty(input: GateCheckInInput): Promise<{
    attendanceLog: AttendanceLog;
    updatedTicket: TicketRecord;
    updatedSupporter: SupporterUser;
  }> {
    const snapshot = this.readSnapshot();
    const ticket = snapshot.tickets.find((t) => t.ticketId === input.ticketId);
    if (!ticket) {
      throw new Error(`Ticket ${input.ticketId} not found.`);
    }
    if (ticket.status === 'flagged') {
      throw new Error(
        `Ticket ${ticket.ticketId} is FLAGGED for moderation and cannot clear the stadium gate.`
      );
    }
    if (ticket.status === 'used') {
      throw new Error(
        `Ticket ${ticket.ticketId} has already been checked in at the gate.`
      );
    }

    const supporter = snapshot.users.find((u) => u.uid === ticket.buyerUid);
    if (!supporter) {
      throw new Error(`Supporter account ${ticket.buyerUid} not found.`);
    }

    const pointsAwarded =
      input.pointsToAward ?? (ticket.occupantType === 'dependent' ? 80 : 120);
    const nextPoints = (supporter.loyaltyPoints || 0) + pointsAwarded;
    const nextAttended = (supporter.totalMatchesAttended || 0) + 1;
    const nextTier = computeLoyaltyTier(nextPoints);

    ticket.status = 'used';
    supporter.loyaltyPoints = nextPoints;
    supporter.totalMatchesAttended = nextAttended;
    supporter.loyaltyTier = nextTier;

    const attendanceLog: AttendanceLog = {
      logId: generateId('ATT'),
      ticketId: ticket.ticketId,
      matchId: ticket.matchId,
      seatId: ticket.seatId,
      supporterUid: supporter.uid,
      occupantName: ticket.occupantName,
      occupantGhanaCard: ticket.occupantGhanaCard,
      gateName: input.gateName.trim() || 'Main Turnstile 1',
      checkedInAt: new Date().toISOString(),
      pointsAwarded,
      verifiedByAdminUid: input.verifiedByAdminUid,
    };

    snapshot.attendance_logs.unshift(attendanceLog);
    this.writeSnapshot(snapshot);

    return {
      attendanceLog: cloneData(attendanceLog),
      updatedTicket: cloneData(ticket),
      updatedSupporter: cloneData(supporter),
    };
  }

  async moderateRecord(input: ModerateRecordInput): Promise<RepositorySnapshot> {
    const snapshot = this.readSnapshot();
    const { collection: targetCol, recordId, patch } = input;

    if (targetCol === 'tickets') {
      const ticket = snapshot.tickets.find((t) => t.ticketId === recordId);
      if (!ticket) throw new Error(`Ticket ${recordId} not found.`);

      if (
        patch.status === 'valid' ||
        patch.status === 'used' ||
        patch.status === 'flagged'
      ) {
        ticket.status = patch.status;
      }
      if (typeof patch.occupantName === 'string' && patch.occupantName.trim()) {
        ticket.occupantName = patch.occupantName.trim();
      }
      if (typeof patch.occupantPhone === 'string' && patch.occupantPhone.trim()) {
        ticket.occupantPhone = patch.occupantPhone.trim();
      }
    } else if (targetCol === 'matches') {
      const match = snapshot.matches.find((m) => m.matchId === recordId);
      if (!match) throw new Error(`Match ${recordId} not found.`);

      if (patch.status === 'live' || patch.status === 'scheduled') {
        const home = snapshot.clubs.find((c) => c.clubId === match.homeClubId);
        const away = snapshot.clubs.find((c) => c.clubId === match.awayClubId);
        if (!home?.agreedToLiability || !away?.agreedToLiability) {
          throw new Error(
            'Both participating clubs must accept the Property-Damage Revenue-Taxing Agreement before a match can go scheduled or live.'
          );
        }
      }

      if (
        patch.status === 'scheduled' ||
        patch.status === 'live' ||
        patch.status === 'completed' ||
        patch.status === 'postponed'
      ) {
        match.status = patch.status;
      }
      if (typeof patch.basePriceGHS === 'number' && patch.basePriceGHS > 0) {
        match.basePriceGHS = patch.basePriceGHS;
      }
      if (typeof patch.venue === 'string' && patch.venue.trim()) {
        match.venue = patch.venue.trim();
      }
    } else if (targetCol === 'clubs') {
      const club = snapshot.clubs.find((c) => c.clubId === recordId);
      if (!club) throw new Error(`Club ${recordId} not found.`);

      let agreed = club.agreedToLiability;
      if (patch.agreedToLiability === true && !club.agreedToLiability) {
        club.agreedToLiability = true;
        club.liabilityAcceptedAt = new Date().toISOString();
        club.status = 'active';
        agreed = true;
      }
      if (
        patch.status === 'active' ||
        patch.status === 'pending_liability' ||
        patch.status === 'suspended'
      ) {
        if (patch.status === 'active' && !agreed) {
          throw new Error(
            'Cannot activate a club that has not signed the liability agreement.'
          );
        }
        club.status = patch.status;
      }
      if (typeof patch.designatedStand === 'string' && patch.designatedStand.trim()) {
        club.designatedStand = patch.designatedStand.trim();
      }
      if (typeof patch.crestAsset === 'string' && patch.crestAsset.trim()) {
        club.crestAsset = patch.crestAsset.trim();
      }
      if (typeof patch.primaryColor === 'string' && patch.primaryColor.trim()) {
        club.primaryColor = patch.primaryColor.trim();
      }
      if (
        typeof patch.totalDamageTaxOwed === 'number' &&
        patch.totalDamageTaxOwed >= 0
      ) {
        club.totalDamageTaxOwed = patch.totalDamageTaxOwed;
      }
    } else if (targetCol === 'seat_incidents') {
      const incident = snapshot.seat_incidents.find(
        (i) => i.incidentId === recordId
      );
      if (!incident) throw new Error(`Seat incident ${recordId} not found.`);

      if (
        patch.taxStatus === 'assessed' ||
        patch.taxStatus === 'deducted' ||
        patch.taxStatus === 'disputed' ||
        patch.taxStatus === 'waived'
      ) {
        const club = snapshot.clubs.find(
          (c) => c.clubId === incident.responsibleClubId
        );
        const previousStatus = incident.taxStatus;
        if (club) {
          const wasOwed =
            previousStatus === 'assessed' || previousStatus === 'disputed';
          const nowOwed =
            patch.taxStatus === 'assessed' || patch.taxStatus === 'disputed';
          let nextTax = club.totalDamageTaxOwed || 0;
          if (wasOwed && !nowOwed) {
            nextTax = Math.max(0, nextTax - incident.repairCostGHS);
          } else if (!wasOwed && nowOwed) {
            nextTax += incident.repairCostGHS;
          }
          club.totalDamageTaxOwed = Number(nextTax.toFixed(2));
        }
        incident.taxStatus = patch.taxStatus;
      }
    } else if (targetCol === 'users') {
      const user = snapshot.users.find((u) => u.uid === recordId);
      if (!user) throw new Error(`Supporter ${recordId} not found.`);

      if (
        patch.accountStatus === 'active' ||
        patch.accountStatus === 'flagged' ||
        patch.accountStatus === 'suspended'
      ) {
        user.accountStatus = patch.accountStatus;
      }
      if (typeof patch.loyaltyPoints === 'number' && patch.loyaltyPoints >= 0) {
        user.loyaltyPoints = patch.loyaltyPoints;
        user.loyaltyTier = computeLoyaltyTier(patch.loyaltyPoints);
      }
    }

    return this.writeSnapshot(snapshot);
  }

  async createMatchWithSeats(input: CreateMatchInput): Promise<MatchRecord> {
    if (input.homeClubId === input.awayClubId) {
      throw new Error('Home and Away clubs must be different.');
    }
    if (input.basePriceGHS <= 0) {
      throw new Error('Base ticket price in GH₵ must be positive.');
    }

    const snapshot = this.readSnapshot();
    const homeClub = snapshot.clubs.find((c) => c.clubId === input.homeClubId);
    const awayClub = snapshot.clubs.find((c) => c.clubId === input.awayClubId);

    if (!homeClub || !awayClub) {
      throw new Error('Selected clubs do not exist.');
    }
    if (!homeClub.agreedToLiability || !awayClub.agreedToLiability) {
      throw new Error(
        'Both clubs must accept the Property-Damage Revenue-Taxing Agreement before scheduling a match.'
      );
    }

    const matchId = generateId('MAT').toLowerCase();
    const match: MatchRecord = {
      matchId,
      homeClubId: input.homeClubId,
      awayClubId: input.awayClubId,
      venue: input.venue.trim(),
      matchDate: input.matchDate,
      basePriceGHS: Number(input.basePriceGHS.toFixed(2)),
      homeStandName: input.homeStandName.trim() || homeClub.designatedStand,
      awayStandName: input.awayStandName.trim() || awayClub.designatedStand,
      status: 'scheduled',
    };

    const generatedSeats = buildSegregatedMatchSeats(match, homeClub, awayClub);
    snapshot.matches.unshift(match);
    snapshot.seats.push(...generatedSeats);
    this.writeSnapshot(snapshot);

    return cloneData(match);
  }

  async findSupporterByIdentity(queryInput: {
    ghanaCardId?: string;
    phone?: string;
  }): Promise<SupporterIdentityMatch | null> {
    const snapshot = this.readSnapshot();
    return findSupporterMatchByIdentity(snapshot.users, snapshot.tickets, queryInput);
  }

  async getSeatAuditHistory(
    matchId: string,
    seatId: string
  ): Promise<SeatAuditHistoryRecord> {
    const snapshot = this.readSnapshot();
    const seat = snapshot.seats.find((s) => s.seatId === seatId) || null;
    const ticket =
      snapshot.tickets.find(
        (t) => t.matchId === matchId && t.seatId === seatId
      ) || null;
    const buyer = ticket?.buyerUid
      ? snapshot.users.find((u) => u.uid === ticket.buyerUid) || null
      : null;
    const incidents = snapshot.seat_incidents.filter(
      (i) => i.matchId === matchId && i.seatId === seatId
    );
    return cloneData({ seat, ticket, buyer, incidents });
  }

  async issueIdentityBoundTicket(
    input: IssueIdentityTicketInput
  ): Promise<TicketRecord> {
    const snapshot = this.readSnapshot();

    const match = snapshot.matches.find((m) => m.matchId === input.matchId);
    if (!match) throw new Error('Match not found.');

    const seat = snapshot.seats.find((s) => s.seatId === input.seatId);
    if (!seat) throw new Error('Seat not found for this match.');
    if (seat.matchId !== input.matchId) {
      throw new Error('Seat does not belong to the selected match.');
    }
    if (seat.status === 'sold') {
      throw new Error(`Seat ${seat.seatId} is already sold.`);
    }
    if (seat.assignedClubId !== input.supportedClubId) {
      throw new Error(
        `Fandom-segregation violation: Seat ${seat.seatId} belongs to ${seat.standName} (${seat.assignedClubId}), not ${input.supportedClubId}.`
      );
    }

    let resolvedBuyerUid = input.buyerUid;
    if (!resolvedBuyerUid) {
      const candidateCard =
        input.buyerGhanaCard?.trim() ||
        (input.occupantType === 'adult' ? input.occupantGhanaCard.trim() : '');
      const candidatePhone = input.buyerPhone?.trim() || input.occupantPhone.trim();
      const identityMatch = findSupporterMatchByIdentity(
        snapshot.users,
        snapshot.tickets,
        { ghanaCardId: candidateCard, phone: candidatePhone }
      );
      if (identityMatch?.uid) {
        resolvedBuyerUid = identityMatch.uid;
      } else if (input.buyerName?.trim()) {
        const byName = snapshot.users.find(
          (u) => u.fullName.toLowerCase() === input.buyerName!.trim().toLowerCase()
        );
        if (byName) {
          resolvedBuyerUid = byName.uid;
        }
      }
    }

    const now = new Date().toISOString();
    let buyer = resolvedBuyerUid
      ? snapshot.users.find((u) => u.uid === resolvedBuyerUid)
      : undefined;

    if (!buyer) {
      const trimmedBuyerName = (
        input.buyerName ||
        input.occupantName ||
        ''
      ).trim();
      if (!trimmedBuyerName) {
        throw new Error('Please enter or select a Buyer / Guardian name.');
      }
      const cleanBuyerCard = normalizeGhanaCardId(
        input.buyerGhanaCard ||
          (input.occupantType === 'adult' ? input.occupantGhanaCard : '') ||
          `GHA-NEW-${Date.now().toString().slice(-6)}`
      );
      buyer = {
        uid: resolvedBuyerUid || generateId('usr').toLowerCase(),
        fullName: trimmedBuyerName,
        phone: (
          input.buyerPhone ||
          input.occupantPhone ||
          '+233 24 000 0000'
        ).trim(),
        ghanaCardId: cleanBuyerCard,
        role: input.occupantType === 'dependent' ? 'guardian' : 'supporter',
        loyaltyPoints: 0,
        loyaltyTier: 'Bronze',
        totalMatchesAttended: 0,
        createdAt: now,
        supportedClubId: input.supportedClubId,
        accountStatus: 'active',
      };
      snapshot.users.push(buyer);
    }

    const txnId = generateId('TXN');
    const ticketId = generateId('TKT');

    const transaction: TransactionRecord = {
      transactionId: txnId,
      buyerUid: buyer.uid,
      matchId: match.matchId,
      totalAmountGHS: match.basePriceGHS,
      paymentChannel: input.paymentChannel,
      paymentStatus: 'paid',
      seatIds: [seat.seatId],
      createdAt: now,
    };

    const guardianCard = normalizeGhanaCardId(
      input.buyerGhanaCard || buyer.ghanaCardId
    );
    const cleanOccupantCard = input.occupantGhanaCard
      .trim()
      .replace(/^DEP-UNDER15-/i, '');

    const ticket: TicketRecord = {
      ticketId,
      transactionId: txnId,
      matchId: match.matchId,
      seatId: seat.seatId,
      buyerUid: buyer.uid,
      occupantType: input.occupantType,
      occupantName: input.occupantName.trim(),
      occupantGhanaCard:
        input.occupantType === 'dependent'
          ? `DEP-UNDER15-${guardianCard}`
          : cleanOccupantCard,
      occupantPhone: input.occupantPhone.trim() || buyer.phone,
      supportedClubId: input.supportedClubId,
      qrSignature: `BSG-SIG-${ticketId}-${seat.assignedClubId.toUpperCase()}`,
      status: 'valid',
      issuedAt: now,
      guardianGhanaCard:
        input.occupantType === 'dependent' ? guardianCard : undefined,
    };

    snapshot.transactions.unshift(transaction);
    snapshot.tickets.unshift(ticket);
    seat.status = 'sold';
    seat.lockedByUid = buyer.uid;

    const club = snapshot.clubs.find((c) => c.clubId === input.supportedClubId);
    if (club) {
      club.totalTicketRevenueGHS =
        (club.totalTicketRevenueGHS ?? 0) + match.basePriceGHS;
    }

    this.writeSnapshot(snapshot);
    return cloneData(ticket);
  }

  async updateIssuedTicket(input: UpdateIssuedTicketInput): Promise<TicketRecord> {
    const snapshot = this.readSnapshot();
    const ticket = snapshot.tickets.find((t) => t.ticketId === input.ticketId);
    if (!ticket) {
      throw new Error(`Ticket ${input.ticketId} not found.`);
    }

    const trimmedBuyerName = input.buyerName.trim();
    const trimmedOccupantName = input.occupantName.trim();
    const trimmedPhone = input.occupantPhone.trim();
    const rawCard = input.occupantGhanaCard.trim();

    if (!trimmedBuyerName || !trimmedOccupantName || !rawCard || !trimmedPhone) {
      throw new Error(
        'Buyer name, occupant name, Ghana Card ID, and phone number are required.'
      );
    }

    // Update linked buyer/guardian name if found
    const buyer = snapshot.users.find((u) => u.uid === ticket.buyerUid);
    if (buyer) {
      buyer.fullName = trimmedBuyerName;
      if (input.occupantType === 'dependent') {
        buyer.role = 'guardian';
      }
    }

    // Reassign seat if changed
    const nextSeatId = input.seatId.trim();
    if (nextSeatId && nextSeatId !== ticket.seatId) {
      const nextSeat = snapshot.seats.find((s) => s.seatId === nextSeatId);
      if (!nextSeat) {
        throw new Error(`Seat ${nextSeatId} not found.`);
      }
      if (nextSeat.matchId !== ticket.matchId) {
        throw new Error(`Seat ${nextSeatId} belongs to a different match.`);
      }
      if (nextSeat.status !== 'available') {
        throw new Error(`Seat ${nextSeatId} is currently ${nextSeat.status}.`);
      }

      const oldSeat = snapshot.seats.find(
        (s) => s.seatId === ticket.seatId && s.matchId === ticket.matchId
      );
      if (oldSeat) {
        oldSeat.status = 'available';
        oldSeat.lockedByUid = null;
      }

      nextSeat.status = 'sold';
      nextSeat.lockedByUid = ticket.buyerUid;

      const txn = snapshot.transactions.find(
        (tx) => tx.transactionId === ticket.transactionId
      );
      if (txn) {
        txn.seatIds = txn.seatIds.map((id) =>
          id === ticket.seatId ? nextSeat.seatId : id
        );
      }

      ticket.seatId = nextSeat.seatId;
      ticket.supportedClubId = nextSeat.assignedClubId;
      ticket.qrSignature = `BSG-SIG-${ticket.ticketId}-${nextSeat.assignedClubId.toUpperCase()}`;
    }

    const cleanCard = normalizeGhanaCardId(rawCard.replace(/^DEP-UNDER15-/i, ''));
    ticket.occupantType = input.occupantType;
    ticket.occupantName = trimmedOccupantName;
    ticket.occupantPhone = trimmedPhone;
    if (input.occupantType === 'dependent') {
      ticket.guardianGhanaCard = cleanCard;
      ticket.occupantGhanaCard = `DEP-UNDER15-${cleanCard}`;
    } else {
      ticket.guardianGhanaCard = undefined;
      ticket.occupantGhanaCard = cleanCard;
    }

    // Keep any attendance logs for this ticket in sync
    for (const log of snapshot.attendance_logs) {
      if (log.ticketId === ticket.ticketId) {
        log.occupantName = ticket.occupantName;
        log.occupantGhanaCard = ticket.occupantGhanaCard;
        log.seatId = ticket.seatId;
      }
    }

    this.writeSnapshot(snapshot);
    return cloneData(ticket);
  }
}
