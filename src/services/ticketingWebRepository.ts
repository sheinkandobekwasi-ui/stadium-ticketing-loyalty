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
  UpdateIssuedTicketInput,
} from '../types/ticketing';

/**
 * Cloud Firestore Repository Contract (`TicketingWebRepository`).
 *
 * All React contexts and UI pages read/write exclusively through this interface.
 * Primary implementation: `FirestoreTicketingRepository` using Cloud Firestore collections:
 *   `users`, `clubs`, `matches`, `seats`, `tickets`, `transactions`,
 *   `attendance_logs`, `seat_incidents`.
 *
 * Uses Firestore `runTransaction` for seat locking/ticket issuance, gate check-in
 * loyalty updates, and end-of-day seat damage audits.
 */
export interface TicketingWebRepository {
  getSnapshot(): Promise<RepositorySnapshot>;
  seedDemoFirestoreData(): Promise<RepositorySnapshot>;

  registerClubWithLiability(input: RegisterClubInput): Promise<ClubRecord>;

  auditDamagedSeat(input: AuditDamagedSeatInput): Promise<{
    incident: SeatIncident;
    updatedClub: ClubRecord;
    flaggedTicket: TicketRecord | null;
  }>;

  recordGateCheckInAndLoyalty(input: GateCheckInInput): Promise<{
    attendanceLog: AttendanceLog;
    updatedTicket: TicketRecord;
    updatedSupporter: SupporterUser;
  }>;

  moderateRecord(input: ModerateRecordInput): Promise<RepositorySnapshot>;

  createMatchWithSeats(input: CreateMatchInput): Promise<MatchRecord>;

  issueIdentityBoundTicket(input: IssueIdentityTicketInput): Promise<TicketRecord>;

  /**
   * Update an issued ticket's buyer/occupant identity details, occupant type,
   * or assigned seat after purchase.
   */
  updateIssuedTicket(input: UpdateIssuedTicketInput): Promise<TicketRecord>;

  /**
   * Lookup a supporter or past ticket occupant by Ghana Card ID or phone number
   * for automatic Buyer / Guardian name syncing.
   */
  findSupporterByIdentity(query: {
    ghanaCardId?: string;
    phone?: string;
  }): Promise<SupporterIdentityMatch | null>;

  /**
   * Query historical seat, bound occupant/guardian, and damage audit records
   * for any match/seat (used by end-of-day and post-match audits).
   */
  getSeatAuditHistory(matchId: string, seatId: string): Promise<SeatAuditHistoryRecord>;
}
