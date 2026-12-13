export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold/VIP';

export type AdminRole =
  | 'Super Admin'
  | 'Matchday Gate Officer'
  | 'Club Compliance Officer'
  | 'Discipline Auditor';

export interface AdminSession {
  adminId: string;
  fullName: string;
  email: string;
  role: AdminRole;
  badgeCode: string;
  signedInAt: string;
}

export interface SupporterUser {
  uid: string;
  fullName: string;
  phone: string;
  ghanaCardId: string;
  role: 'supporter' | 'guardian' | 'admin';
  adminRole?: AdminRole;
  badgeCode?: string;
  email?: string;
  loyaltyPoints: number;
  loyaltyTier: LoyaltyTier;
  totalMatchesAttended: number;
  createdAt: string;
  supportedClubId?: string;
  accountStatus?: 'active' | 'flagged' | 'suspended';
}

export interface ClubRecord {
  clubId: string;
  clubName: string;
  shortCode: string;
  crestAsset: string;
  designatedStand: string;
  agreedToLiability: boolean;
  liabilityAcceptedAt: string | null;
  totalDamageTaxOwed: number;
  totalTicketRevenueGHS?: number;
  primaryColor?: string;
  status?: 'active' | 'pending_liability' | 'suspended';
}

export type MatchStatus = 'scheduled' | 'live' | 'completed' | 'postponed';

export interface MatchRecord {
  matchId: string;
  homeClubId: string;
  awayClubId: string;
  venue: string;
  matchDate: string;
  basePriceGHS: number;
  homeStandName: string;
  awayStandName: string;
  status: MatchStatus;
}

export type SeatStatus = 'available' | 'locked' | 'sold';

export interface SeatRecord {
  seatId: string;
  matchId: string;
  standName: string;
  assignedClubId: string;
  block: string;
  row: string;
  seatNumber: number;
  status: SeatStatus;
  lockedByUid: string | null;
}

export type OccupantType = 'adult' | 'dependent';
export type TicketStatus = 'valid' | 'used' | 'flagged';

export interface TicketRecord {
  ticketId: string;
  transactionId: string;
  matchId: string;
  seatId: string;
  buyerUid: string;
  occupantType: OccupantType;
  occupantName: string;
  occupantGhanaCard: string;
  occupantPhone: string;
  supportedClubId: string;
  qrSignature: string;
  status: TicketStatus;
  issuedAt: string;
  guardianGhanaCard?: string;
}

export type PaymentChannel = 'momo' | 'card' | 'bank';

export interface TransactionRecord {
  transactionId: string;
  buyerUid: string;
  matchId: string;
  totalAmountGHS: number;
  paymentChannel: PaymentChannel;
  paymentStatus: 'paid' | 'pending' | 'refunded';
  seatIds: string[];
  createdAt: string;
}

export interface AttendanceLog {
  logId: string;
  ticketId: string;
  matchId: string;
  seatId: string;
  supporterUid: string;
  occupantName: string;
  occupantGhanaCard: string;
  gateName: string;
  checkedInAt: string;
  pointsAwarded: number;
  verifiedByAdminUid: string;
}

export type IncidentSeverity = 'minor' | 'moderate' | 'severe';
export type IncidentTaxStatus = 'assessed' | 'deducted' | 'disputed' | 'waived';

export interface SeatIncident {
  incidentId: string;
  matchId: string;
  seatId: string;
  ticketId: string | null;
  responsibleClubId: string;
  standName: string;
  occupantUid: string | null;
  occupantName: string;
  occupantType: OccupantType | 'unassigned';
  occupantGhanaCard: string;
  guardianGhanaCard?: string;
  damageDescription: string;
  repairCostGHS: number;
  severity: IncidentSeverity;
  taxStatus: IncidentTaxStatus;
  ticketFlagged: boolean;
  reportedAt: string;
  reportedBy: string;
}

export interface RepositorySnapshot {
  users: SupporterUser[];
  clubs: ClubRecord[];
  matches: MatchRecord[];
  seats: SeatRecord[];
  tickets: TicketRecord[];
  transactions: TransactionRecord[];
  attendance_logs: AttendanceLog[];
  seat_incidents: SeatIncident[];
}

export interface RegisterClubInput {
  clubName: string;
  shortCode: string;
  crestAsset: string;
  designatedStand: string;
  agreedToLiability: boolean;
  primaryColor?: string;
}

export interface AuditDamagedSeatInput {
  matchId: string;
  seatId: string;
  damageDescription: string;
  repairCostGHS: number;
  severity: IncidentSeverity;
  flagOccupantTicket: boolean;
  reportedBy: string;
}

export interface GateCheckInInput {
  ticketId: string;
  gateName: string;
  pointsToAward?: number;
  verifiedByAdminUid: string;
}

export type ModeratableCollection =
  | 'tickets'
  | 'matches'
  | 'clubs'
  | 'seat_incidents'
  | 'users';

export interface ModerateRecordInput {
  collection: ModeratableCollection;
  recordId: string;
  patch: Record<string, unknown>;
  reason: string;
  moderatedBy: string;
}

export interface CreateMatchInput {
  homeClubId: string;
  awayClubId: string;
  venue: string;
  matchDate: string;
  basePriceGHS: number;
  homeStandName: string;
  awayStandName: string;
}

export interface IssueIdentityTicketInput {
  matchId: string;
  seatId: string;
  /** Optional when issuing to a new/custom buyer or matching by Ghana Card / phone */
  buyerUid?: string;
  /** Custom or auto-synced Buyer / Guardian name */
  buyerName?: string;
  /** Buyer / Guardian Ghana Card ID (used for auto-sync or creating a new supporter record) */
  buyerGhanaCard?: string;
  /** Buyer / Guardian phone number */
  buyerPhone?: string;
  occupantType: OccupantType;
  occupantName: string;
  occupantGhanaCard: string;
  occupantPhone: string;
  supportedClubId: string;
  paymentChannel: PaymentChannel;
}

export interface SupporterIdentityMatch {
  uid?: string;
  fullName: string;
  ghanaCardId: string;
  phone: string;
  source: 'supporter' | 'ticket';
  matchedBy: 'ghanaCardId' | 'phone' | 'name';
  loyaltyTier?: LoyaltyTier;
  accountStatus?: SupporterUser['accountStatus'];
}

export interface SeatAuditHistoryRecord {
  seat: SeatRecord | null;
  ticket: TicketRecord | null;
  buyer: SupporterUser | null;
  incidents: SeatIncident[];
}

export interface UpdateIssuedTicketInput {
  ticketId: string;
  buyerName: string;
  occupantName: string;
  occupantGhanaCard: string;
  occupantPhone: string;
  occupantType: OccupantType;
  seatId: string;
  updatedBy?: string;
}
