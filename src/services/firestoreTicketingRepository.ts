import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { db } from '../firebase/config';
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
  SeatRecord,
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
} from './repositoryHelpers';
import { SEED_SNAPSHOT } from './seedData';
import type { TicketingWebRepository } from './ticketingWebRepository';

export { computeLoyaltyTier };

const COLLECTIONS = {
  users: 'users',
  clubs: 'clubs',
  matches: 'matches',
  seats: 'seats',
  tickets: 'tickets',
  transactions: 'transactions',
  attendance_logs: 'attendance_logs',
  seat_incidents: 'seat_incidents',
} as const;

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      clean[key] = val;
    }
  }
  return clean as T;
}

function requireFirestore(): Firestore {
  if (!db) {
    throw new Error(
      'Cloud Firestore is not configured. Populate VITE_FIREBASE_* keys in admin_dashboard/.env and restart the dev server.'
    );
  }
  return db;
}

export class FirestoreTicketingRepository implements TicketingWebRepository {
  async getSnapshot(): Promise<RepositorySnapshot> {
    const firestore = requireFirestore();

    const [
      usersSnap,
      clubsSnap,
      matchesSnap,
      seatsSnap,
      ticketsSnap,
      txnsSnap,
      attendanceSnap,
      incidentsSnap,
    ] = await Promise.all([
      getDocs(collection(firestore, COLLECTIONS.users)),
      getDocs(collection(firestore, COLLECTIONS.clubs)),
      getDocs(collection(firestore, COLLECTIONS.matches)),
      getDocs(collection(firestore, COLLECTIONS.seats)),
      getDocs(collection(firestore, COLLECTIONS.tickets)),
      getDocs(collection(firestore, COLLECTIONS.transactions)),
      getDocs(collection(firestore, COLLECTIONS.attendance_logs)),
      getDocs(collection(firestore, COLLECTIONS.seat_incidents)),
    ]);

    const users = usersSnap.docs.map((d) => d.data() as SupporterUser);
    const clubs = clubsSnap.docs
      .map((d) => d.data() as ClubRecord)
      .sort((a, b) => a.clubName.localeCompare(b.clubName));
    const matches = matchesSnap.docs
      .map((d) => d.data() as MatchRecord)
      .sort((a, b) => b.matchDate.localeCompare(a.matchDate));
    const seats = seatsSnap.docs
      .map((d) => d.data() as SeatRecord)
      .sort((a, b) => a.seatId.localeCompare(b.seatId));
    const tickets = ticketsSnap.docs
      .map((d) => d.data() as TicketRecord)
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
    const transactions = txnsSnap.docs
      .map((d) => d.data() as TransactionRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const attendance_logs = attendanceSnap.docs
      .map((d) => d.data() as AttendanceLog)
      .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));
    const seat_incidents = incidentsSnap.docs
      .map((d) => d.data() as SeatIncident)
      .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));

    return {
      users,
      clubs,
      matches,
      seats,
      tickets,
      transactions,
      attendance_logs,
      seat_incidents,
    };
  }

  async seedDemoFirestoreData(): Promise<RepositorySnapshot> {
    const firestore = requireFirestore();
    const batch = writeBatch(firestore);

    for (const club of SEED_SNAPSHOT.clubs) {
      batch.set(
        doc(firestore, COLLECTIONS.clubs, club.clubId),
        stripUndefined(club as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    for (const user of SEED_SNAPSHOT.users) {
      batch.set(
        doc(firestore, COLLECTIONS.users, user.uid),
        stripUndefined(user as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    for (const match of SEED_SNAPSHOT.matches) {
      batch.set(
        doc(firestore, COLLECTIONS.matches, match.matchId),
        stripUndefined(match as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    for (const seat of SEED_SNAPSHOT.seats) {
      batch.set(
        doc(firestore, COLLECTIONS.seats, seat.seatId),
        stripUndefined(seat as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    for (const ticket of SEED_SNAPSHOT.tickets) {
      batch.set(
        doc(firestore, COLLECTIONS.tickets, ticket.ticketId),
        stripUndefined(ticket as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    for (const txn of SEED_SNAPSHOT.transactions) {
      batch.set(
        doc(firestore, COLLECTIONS.transactions, txn.transactionId),
        stripUndefined(txn as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    for (const log of SEED_SNAPSHOT.attendance_logs) {
      batch.set(
        doc(firestore, COLLECTIONS.attendance_logs, log.logId),
        stripUndefined(log as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    for (const incident of SEED_SNAPSHOT.seat_incidents) {
      batch.set(
        doc(firestore, COLLECTIONS.seat_incidents, incident.incidentId),
        stripUndefined(incident as unknown as Record<string, unknown>),
        { merge: true }
      );
    }

    await batch.commit();
    return this.getSnapshot();
  }

  async registerClubWithLiability(input: RegisterClubInput): Promise<ClubRecord> {
    const firestore = requireFirestore();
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

    const existingClubsSnap = await getDocs(collection(firestore, COLLECTIONS.clubs));
    const duplicate = existingClubsSnap.docs
      .map((d) => d.data() as ClubRecord)
      .find(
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

    await setDoc(
      doc(firestore, COLLECTIONS.clubs, newClub.clubId),
      stripUndefined(newClub as unknown as Record<string, unknown>)
    );
    return newClub;
  }

  async auditDamagedSeat(input: AuditDamagedSeatInput): Promise<{
    incident: SeatIncident;
    updatedClub: ClubRecord;
    flaggedTicket: TicketRecord | null;
  }> {
    const firestore = requireFirestore();

    if (input.repairCostGHS <= 0 || Number.isNaN(input.repairCostGHS)) {
      throw new Error('Repair cost in GH₵ must be greater than zero.');
    }
    if (!input.damageDescription.trim()) {
      throw new Error('Please provide a clear damage assessment description.');
    }

    // Locate any bound ticket for (matchId, seatId) so all transaction reads happen via doc refs.
    const ticketLookup = await getDocs(
      query(
        collection(firestore, COLLECTIONS.tickets),
        where('matchId', '==', input.matchId),
        where('seatId', '==', input.seatId)
      )
    );
    const candidateTicketId = ticketLookup.docs[0]?.id ?? null;
    const candidateBuyerUid =
      (ticketLookup.docs[0]?.data() as TicketRecord | undefined)?.buyerUid ?? null;

    const seatRef = doc(firestore, COLLECTIONS.seats, input.seatId);
    const incidentId = generateId('INC');
    const incidentRef = doc(firestore, COLLECTIONS.seat_incidents, incidentId);

    return runTransaction(firestore, async (tx) => {
      const seatSnap = await tx.get(seatRef);
      if (!seatSnap.exists()) {
        throw new Error(
          `Seat ${input.seatId} was not found for match ${input.matchId}.`
        );
      }
      const seat = seatSnap.data() as SeatRecord;
      if (seat.matchId !== input.matchId) {
        throw new Error(`Seat ${input.seatId} belongs to a different match.`);
      }

      const ticketRef = candidateTicketId
        ? doc(firestore, COLLECTIONS.tickets, candidateTicketId)
        : null;
      const ticketSnap = ticketRef ? await tx.get(ticketRef) : null;
      const boundTicket =
        ticketSnap && ticketSnap.exists() ? (ticketSnap.data() as TicketRecord) : null;

      const responsibleClubId = boundTicket?.supportedClubId || seat.assignedClubId;
      const clubRef = doc(firestore, COLLECTIONS.clubs, responsibleClubId);
      const clubSnap = await tx.get(clubRef);
      if (!clubSnap.exists()) {
        throw new Error(`Responsible club ${responsibleClubId} not found.`);
      }
      const club = clubSnap.data() as ClubRecord;

      const guardianRef = candidateBuyerUid
        ? doc(firestore, COLLECTIONS.users, candidateBuyerUid)
        : null;
      const guardianSnap = guardianRef ? await tx.get(guardianRef) : null;
      const guardian =
        guardianSnap && guardianSnap.exists()
          ? (guardianSnap.data() as SupporterUser)
          : null;

      const guardianGhanaCard =
        boundTicket?.occupantType === 'dependent'
          ? boundTicket.guardianGhanaCard || guardian?.ghanaCardId || 'UNKNOWN-GUARDIAN'
          : undefined;

      let flaggedTicket: TicketRecord | null = null;
      if (boundTicket && ticketRef && input.flagOccupantTicket) {
        flaggedTicket = { ...boundTicket, status: 'flagged' };
        tx.update(ticketRef, { status: 'flagged' });
        if (guardian && guardianRef) {
          tx.update(guardianRef, { accountStatus: 'flagged' });
        }
      }

      const nextTaxOwed = Number(
        ((club.totalDamageTaxOwed || 0) + input.repairCostGHS).toFixed(2)
      );
      tx.update(clubRef, { totalDamageTaxOwed: nextTaxOwed });

      const incident: SeatIncident = {
        incidentId,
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

      tx.set(
        incidentRef,
        stripUndefined(incident as unknown as Record<string, unknown>)
      );

      return {
        incident,
        updatedClub: { ...club, totalDamageTaxOwed: nextTaxOwed },
        flaggedTicket,
      };
    });
  }

  async recordGateCheckInAndLoyalty(input: GateCheckInInput): Promise<{
    attendanceLog: AttendanceLog;
    updatedTicket: TicketRecord;
    updatedSupporter: SupporterUser;
  }> {
    const firestore = requireFirestore();
    const ticketRef = doc(firestore, COLLECTIONS.tickets, input.ticketId);
    const logId = generateId('ATT');
    const logRef = doc(firestore, COLLECTIONS.attendance_logs, logId);

    // Pre-read ticket once to locate supporter doc ref for the transaction
    const initialTicketSnap = await getDoc(ticketRef);
    if (!initialTicketSnap.exists()) {
      throw new Error(`Ticket ${input.ticketId} not found.`);
    }
    const initialTicket = initialTicketSnap.data() as TicketRecord;
    const supporterRef = doc(firestore, COLLECTIONS.users, initialTicket.buyerUid);

    return runTransaction(firestore, async (tx) => {
      const ticketSnap = await tx.get(ticketRef);
      if (!ticketSnap.exists()) {
        throw new Error(`Ticket ${input.ticketId} not found.`);
      }
      const ticket = ticketSnap.data() as TicketRecord;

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

      const supporterSnap = await tx.get(supporterRef);
      if (!supporterSnap.exists()) {
        throw new Error(`Supporter account ${ticket.buyerUid} not found.`);
      }
      const supporter = supporterSnap.data() as SupporterUser;

      const pointsAwarded =
        input.pointsToAward ?? (ticket.occupantType === 'dependent' ? 80 : 120);
      const nextPoints = (supporter.loyaltyPoints || 0) + pointsAwarded;
      const nextAttended = (supporter.totalMatchesAttended || 0) + 1;
      const nextTier = computeLoyaltyTier(nextPoints);

      tx.update(ticketRef, { status: 'used' });
      tx.update(supporterRef, {
        loyaltyPoints: nextPoints,
        totalMatchesAttended: nextAttended,
        loyaltyTier: nextTier,
      });

      const attendanceLog: AttendanceLog = {
        logId,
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

      tx.set(
        logRef,
        stripUndefined(attendanceLog as unknown as Record<string, unknown>)
      );

      return {
        attendanceLog,
        updatedTicket: { ...ticket, status: 'used' },
        updatedSupporter: {
          ...supporter,
          loyaltyPoints: nextPoints,
          totalMatchesAttended: nextAttended,
          loyaltyTier: nextTier,
        },
      };
    });
  }

  async moderateRecord(input: ModerateRecordInput): Promise<RepositorySnapshot> {
    const firestore = requireFirestore();
    const { collection: targetCol, recordId, patch } = input;

    if (targetCol === 'tickets') {
      const ticketRef = doc(firestore, COLLECTIONS.tickets, recordId);
      const ticketSnap = await getDoc(ticketRef);
      if (!ticketSnap.exists()) throw new Error(`Ticket ${recordId} not found.`);

      const updates: Partial<TicketRecord> = {};
      if (
        patch.status === 'valid' ||
        patch.status === 'used' ||
        patch.status === 'flagged'
      ) {
        updates.status = patch.status;
      }
      if (typeof patch.occupantName === 'string' && patch.occupantName.trim()) {
        updates.occupantName = patch.occupantName.trim();
      }
      if (typeof patch.occupantPhone === 'string' && patch.occupantPhone.trim()) {
        updates.occupantPhone = patch.occupantPhone.trim();
      }
      await updateDoc(ticketRef, updates);
    } else if (targetCol === 'matches') {
      const matchRef = doc(firestore, COLLECTIONS.matches, recordId);
      const matchSnap = await getDoc(matchRef);
      if (!matchSnap.exists()) throw new Error(`Match ${recordId} not found.`);
      const match = matchSnap.data() as MatchRecord;

      if (patch.status === 'live' || patch.status === 'scheduled') {
        const [homeSnap, awaySnap] = await Promise.all([
          getDoc(doc(firestore, COLLECTIONS.clubs, match.homeClubId)),
          getDoc(doc(firestore, COLLECTIONS.clubs, match.awayClubId)),
        ]);
        const home = homeSnap.data() as ClubRecord | undefined;
        const away = awaySnap.data() as ClubRecord | undefined;
        if (!home?.agreedToLiability || !away?.agreedToLiability) {
          throw new Error(
            'Both participating clubs must accept the Property-Damage Revenue-Taxing Agreement before a match can go scheduled or live.'
          );
        }
      }

      const updates: Partial<MatchRecord> = {};
      if (
        patch.status === 'scheduled' ||
        patch.status === 'live' ||
        patch.status === 'completed' ||
        patch.status === 'postponed'
      ) {
        updates.status = patch.status;
      }
      if (typeof patch.basePriceGHS === 'number' && patch.basePriceGHS > 0) {
        updates.basePriceGHS = patch.basePriceGHS;
      }
      if (typeof patch.venue === 'string' && patch.venue.trim()) {
        updates.venue = patch.venue.trim();
      }
      await updateDoc(matchRef, updates);
    } else if (targetCol === 'clubs') {
      const clubRef = doc(firestore, COLLECTIONS.clubs, recordId);
      const clubSnap = await getDoc(clubRef);
      if (!clubSnap.exists()) throw new Error(`Club ${recordId} not found.`);
      const club = clubSnap.data() as ClubRecord;

      const updates: Partial<ClubRecord> = {};
      let agreed = club.agreedToLiability;
      if (patch.agreedToLiability === true && !club.agreedToLiability) {
        updates.agreedToLiability = true;
        updates.liabilityAcceptedAt = new Date().toISOString();
        updates.status = 'active';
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
        updates.status = patch.status;
      }
      if (typeof patch.designatedStand === 'string' && patch.designatedStand.trim()) {
        updates.designatedStand = patch.designatedStand.trim();
      }
      if (typeof patch.crestAsset === 'string' && patch.crestAsset.trim()) {
        updates.crestAsset = patch.crestAsset.trim();
      }
      if (typeof patch.primaryColor === 'string' && patch.primaryColor.trim()) {
        updates.primaryColor = patch.primaryColor.trim();
      }
      if (
        typeof patch.totalDamageTaxOwed === 'number' &&
        patch.totalDamageTaxOwed >= 0
      ) {
        updates.totalDamageTaxOwed = patch.totalDamageTaxOwed;
      }
      await updateDoc(clubRef, updates);
    } else if (targetCol === 'seat_incidents') {
      const incidentRef = doc(firestore, COLLECTIONS.seat_incidents, recordId);
      const initialIncSnap = await getDoc(incidentRef);
      if (!initialIncSnap.exists()) {
        throw new Error(`Seat incident ${recordId} not found.`);
      }
      const initialInc = initialIncSnap.data() as SeatIncident;
      const clubRef = doc(
        firestore,
        COLLECTIONS.clubs,
        initialInc.responsibleClubId
      );

      await runTransaction(firestore, async (tx) => {
        const incSnap = await tx.get(incidentRef);
        if (!incSnap.exists()) {
          throw new Error(`Seat incident ${recordId} not found.`);
        }
        const incident = incSnap.data() as SeatIncident;
        const clubSnap = await tx.get(clubRef);

        if (
          patch.taxStatus === 'assessed' ||
          patch.taxStatus === 'deducted' ||
          patch.taxStatus === 'disputed' ||
          patch.taxStatus === 'waived'
        ) {
          const previousStatus = incident.taxStatus;
          if (clubSnap.exists()) {
            const club = clubSnap.data() as ClubRecord;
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
            tx.update(clubRef, { totalDamageTaxOwed: Number(nextTax.toFixed(2)) });
          }
          tx.update(incidentRef, { taxStatus: patch.taxStatus });
        }
      });
    } else if (targetCol === 'users') {
      const userRef = doc(firestore, COLLECTIONS.users, recordId);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) throw new Error(`Supporter ${recordId} not found.`);

      const updates: Partial<SupporterUser> = {};
      if (
        patch.accountStatus === 'active' ||
        patch.accountStatus === 'flagged' ||
        patch.accountStatus === 'suspended'
      ) {
        updates.accountStatus = patch.accountStatus;
      }
      if (typeof patch.loyaltyPoints === 'number' && patch.loyaltyPoints >= 0) {
        updates.loyaltyPoints = patch.loyaltyPoints;
        updates.loyaltyTier = computeLoyaltyTier(patch.loyaltyPoints);
      }
      await updateDoc(userRef, updates);
    }

    return this.getSnapshot();
  }

  async createMatchWithSeats(input: CreateMatchInput): Promise<MatchRecord> {
    const firestore = requireFirestore();
    if (input.homeClubId === input.awayClubId) {
      throw new Error('Home and Away clubs must be different.');
    }
    if (input.basePriceGHS <= 0) {
      throw new Error('Base ticket price in GH₵ must be positive.');
    }

    const [homeSnap, awaySnap] = await Promise.all([
      getDoc(doc(firestore, COLLECTIONS.clubs, input.homeClubId)),
      getDoc(doc(firestore, COLLECTIONS.clubs, input.awayClubId)),
    ]);

    if (!homeSnap.exists() || !awaySnap.exists()) {
      throw new Error('Selected clubs do not exist in Firestore.');
    }
    const homeClub = homeSnap.data() as ClubRecord;
    const awayClub = awaySnap.data() as ClubRecord;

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

    const batch = writeBatch(firestore);
    batch.set(
      doc(firestore, COLLECTIONS.matches, match.matchId),
      stripUndefined(match as unknown as Record<string, unknown>)
    );
    for (const seat of generatedSeats) {
      batch.set(
        doc(firestore, COLLECTIONS.seats, seat.seatId),
        stripUndefined(seat as unknown as Record<string, unknown>)
      );
    }
    await batch.commit();
    return match;
  }

  async findSupporterByIdentity(queryInput: {
    ghanaCardId?: string;
    phone?: string;
  }): Promise<SupporterIdentityMatch | null> {
    const firestore = requireFirestore();
    const [usersSnap, ticketsSnap] = await Promise.all([
      getDocs(collection(firestore, COLLECTIONS.users)),
      getDocs(collection(firestore, COLLECTIONS.tickets)),
    ]);
    const users = usersSnap.docs.map((d) => d.data() as SupporterUser);
    const tickets = ticketsSnap.docs.map((d) => d.data() as TicketRecord);
    return findSupporterMatchByIdentity(users, tickets, queryInput);
  }

  async getSeatAuditHistory(
    matchId: string,
    seatId: string
  ): Promise<SeatAuditHistoryRecord> {
    const firestore = requireFirestore();
    const [seatSnap, ticketsSnap, incidentsSnap] = await Promise.all([
      getDoc(doc(firestore, COLLECTIONS.seats, seatId)),
      getDocs(
        query(
          collection(firestore, COLLECTIONS.tickets),
          where('matchId', '==', matchId),
          where('seatId', '==', seatId)
        )
      ),
      getDocs(
        query(
          collection(firestore, COLLECTIONS.seat_incidents),
          where('matchId', '==', matchId),
          where('seatId', '==', seatId)
        )
      ),
    ]);

    const seat = seatSnap.exists() ? (seatSnap.data() as SeatRecord) : null;
    const ticket = (ticketsSnap.docs[0]?.data() as TicketRecord | undefined) || null;
    let buyer: SupporterUser | null = null;
    if (ticket?.buyerUid) {
      const buyerSnap = await getDoc(doc(firestore, COLLECTIONS.users, ticket.buyerUid));
      if (buyerSnap.exists()) {
        buyer = buyerSnap.data() as SupporterUser;
      }
    }
    const incidents = incidentsSnap.docs.map((d) => d.data() as SeatIncident);
    return { seat, ticket, buyer, incidents };
  }

  async issueIdentityBoundTicket(
    input: IssueIdentityTicketInput
  ): Promise<TicketRecord> {
    const firestore = requireFirestore();

    // Resolve any existing supporter UID prior to transaction so all transaction reads use doc refs
    let resolvedBuyerUid = input.buyerUid;
    if (!resolvedBuyerUid) {
      const candidateCard =
        input.buyerGhanaCard?.trim() ||
        (input.occupantType === 'adult' ? input.occupantGhanaCard.trim() : '');
      const candidatePhone = input.buyerPhone?.trim() || input.occupantPhone.trim();
      const identityMatch = await this.findSupporterByIdentity({
        ghanaCardId: candidateCard,
        phone: candidatePhone,
      });
      if (identityMatch?.uid) {
        resolvedBuyerUid = identityMatch.uid;
      } else if (input.buyerName?.trim()) {
        const usersSnap = await getDocs(collection(firestore, COLLECTIONS.users));
        const byName = usersSnap.docs
          .map((d) => d.data() as SupporterUser)
          .find(
            (u) =>
              u.fullName.toLowerCase() === input.buyerName!.trim().toLowerCase()
          );
        if (byName) {
          resolvedBuyerUid = byName.uid;
        }
      }
    }

    const matchRef = doc(firestore, COLLECTIONS.matches, input.matchId);
    const seatRef = doc(firestore, COLLECTIONS.seats, input.seatId);
    const clubRef = doc(firestore, COLLECTIONS.clubs, input.supportedClubId);
    const finalBuyerUid = resolvedBuyerUid || generateId('usr').toLowerCase();
    const buyerRef = doc(firestore, COLLECTIONS.users, finalBuyerUid);
    const txnId = generateId('TXN');
    const ticketId = generateId('TKT');
    const txnRef = doc(firestore, COLLECTIONS.transactions, txnId);
    const ticketRef = doc(firestore, COLLECTIONS.tickets, ticketId);

    return runTransaction(firestore, async (tx) => {
      const [matchSnap, seatSnap, clubSnap, buyerSnap] = await Promise.all([
        tx.get(matchRef),
        tx.get(seatRef),
        tx.get(clubRef),
        tx.get(buyerRef),
      ]);

      if (!matchSnap.exists()) throw new Error('Match not found.');
      const match = matchSnap.data() as MatchRecord;

      if (!seatSnap.exists()) throw new Error('Seat not found for this match.');
      const seat = seatSnap.data() as SeatRecord;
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

      const now = new Date().toISOString();
      let buyer: SupporterUser;

      if (buyerSnap.exists()) {
        buyer = buyerSnap.data() as SupporterUser;
      } else {
        const trimmedBuyerName = (
          input.buyerName || input.occupantName || ''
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
          uid: finalBuyerUid,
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
        tx.set(
          buyerRef,
          stripUndefined(buyer as unknown as Record<string, unknown>)
        );
      }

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

      tx.set(
        txnRef,
        stripUndefined(transaction as unknown as Record<string, unknown>)
      );
      tx.set(
        ticketRef,
        stripUndefined(ticket as unknown as Record<string, unknown>)
      );
      tx.update(seatRef, {
        status: 'sold',
        lockedByUid: buyer.uid,
      });

      if (clubSnap.exists()) {
        const club = clubSnap.data() as ClubRecord;
        tx.update(clubRef, {
          totalTicketRevenueGHS:
            (club.totalTicketRevenueGHS ?? 0) + match.basePriceGHS,
        });
      }

      return ticket;
    });
  }

  async updateIssuedTicket(input: UpdateIssuedTicketInput): Promise<TicketRecord> {
    const firestore = requireFirestore();
    const ticketRef = doc(firestore, COLLECTIONS.tickets, input.ticketId);
    const initialSnap = await getDoc(ticketRef);
    if (!initialSnap.exists()) {
      throw new Error(`Ticket ${input.ticketId} not found.`);
    }
    const initialTicket = initialSnap.data() as TicketRecord;

    const cleanCard = normalizeGhanaCardId(
      input.occupantGhanaCard.trim().replace(/^DEP-UNDER15-/i, '')
    );
    const nextSeatId = input.seatId.trim();

    return runTransaction(firestore, async (tx) => {
      const tSnap = await tx.get(ticketRef);
      if (!tSnap.exists()) throw new Error(`Ticket ${input.ticketId} not found.`);
      const ticket = tSnap.data() as TicketRecord;

      const buyerRef = doc(firestore, COLLECTIONS.users, ticket.buyerUid);
      const buyerSnap = await tx.get(buyerRef);

      let updatedSeatId = ticket.seatId;
      let updatedClubId = ticket.supportedClubId;
      let updatedQrSignature = ticket.qrSignature;

      if (nextSeatId && nextSeatId !== ticket.seatId) {
        const oldSeatRef = doc(firestore, COLLECTIONS.seats, ticket.seatId);
        const newSeatRef = doc(firestore, COLLECTIONS.seats, nextSeatId);
        const [oldSeatSnap, newSeatSnap] = await Promise.all([
          tx.get(oldSeatRef),
          tx.get(newSeatRef),
        ]);
        if (!newSeatSnap.exists()) {
          throw new Error(`Seat ${nextSeatId} not found.`);
        }
        const newSeat = newSeatSnap.data() as SeatRecord;
        if (newSeat.matchId !== ticket.matchId) {
          throw new Error(`Seat ${nextSeatId} belongs to a different match.`);
        }
        if (newSeat.status !== 'available') {
          throw new Error(`Seat ${nextSeatId} is currently ${newSeat.status}.`);
        }

        if (oldSeatSnap.exists()) {
          tx.update(oldSeatRef, { status: 'available', lockedByUid: null });
        }
        tx.update(newSeatRef, { status: 'sold', lockedByUid: ticket.buyerUid });

        updatedSeatId = newSeat.seatId;
        updatedClubId = newSeat.assignedClubId;
        updatedQrSignature = `BSG-SIG-${ticket.ticketId}-${newSeat.assignedClubId.toUpperCase()}`;

        const txnRef = doc(firestore, COLLECTIONS.transactions, ticket.transactionId);
        const txnSnap = await tx.get(txnRef);
        if (txnSnap.exists()) {
          const txn = txnSnap.data() as TransactionRecord;
          tx.update(txnRef, {
            seatIds: txn.seatIds.map((id) =>
              id === initialTicket.seatId ? newSeat.seatId : id
            ),
          });
        }
      }

      if (buyerSnap.exists() && input.buyerName.trim()) {
        tx.update(buyerRef, { fullName: input.buyerName.trim() });
      }

      const nextOccupantCard =
        input.occupantType === 'dependent'
          ? `DEP-UNDER15-${cleanCard}`
          : cleanCard;

      const updated: TicketRecord = {
        ...ticket,
        seatId: updatedSeatId,
        supportedClubId: updatedClubId,
        qrSignature: updatedQrSignature,
        occupantType: input.occupantType,
        occupantName: input.occupantName.trim(),
        occupantPhone: input.occupantPhone.trim(),
        occupantGhanaCard: nextOccupantCard,
        guardianGhanaCard:
          input.occupantType === 'dependent' ? cleanCard : undefined,
      };

      tx.update(
        ticketRef,
        stripUndefined({
          seatId: updated.seatId,
          supportedClubId: updated.supportedClubId,
          qrSignature: updated.qrSignature,
          occupantType: updated.occupantType,
          occupantName: updated.occupantName,
          occupantPhone: updated.occupantPhone,
          occupantGhanaCard: updated.occupantGhanaCard,
          guardianGhanaCard: updated.guardianGhanaCard ?? null,
        })
      );

      return updated;
    });
  }
}
