import type {
  ClubRecord,
  LoyaltyTier,
  MatchRecord,
  RepositorySnapshot,
  SeatRecord,
} from '../types/ticketing';

/** Compute a supporter's loyalty tier from cumulative points. */
export function computeLoyaltyTier(points: number): LoyaltyTier {
  if (points >= 1000) return 'Gold/VIP';
  if (points >= 400) return 'Silver';
  return 'Bronze';
}

/** Generate a short human-readable identifier with a domain prefix. */
export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  const ts = Date.now().toString().slice(-4);
  return `${prefix}-${ts}${rand}`;
}

/** Sort all repository collections consistently across adapters. */
export function sortRepositorySnapshot(
  snapshot: RepositorySnapshot
): RepositorySnapshot {
  return {
    users: [...snapshot.users],
    clubs: [...snapshot.clubs].sort((a, b) =>
      a.clubName.localeCompare(b.clubName)
    ),
    matches: [...snapshot.matches].sort((a, b) =>
      b.matchDate.localeCompare(a.matchDate)
    ),
    seats: [...snapshot.seats].sort((a, b) => a.seatId.localeCompare(b.seatId)),
    tickets: [...snapshot.tickets].sort((a, b) =>
      b.issuedAt.localeCompare(a.issuedAt)
    ),
    transactions: [...snapshot.transactions].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    attendance_logs: [...snapshot.attendance_logs].sort((a, b) =>
      b.checkedInAt.localeCompare(a.checkedInAt)
    ),
    seat_incidents: [...snapshot.seat_incidents].sort((a, b) =>
      b.reportedAt.localeCompare(a.reportedAt)
    ),
  };
}

/** Build the default segregated home & away seats for a newly scheduled match. */
export function buildSegregatedMatchSeats(
  match: MatchRecord,
  homeClub: ClubRecord,
  awayClub: ClubRecord
): SeatRecord[] {
  const prefix = match.matchId.slice(-4).toUpperCase();
  return [
    ...[1, 2, 3].map((num) => ({
      seatId: `${prefix}-H-0${num}`,
      matchId: match.matchId,
      standName: match.homeStandName,
      assignedClubId: homeClub.clubId,
      block: 'H1',
      row: 'R1',
      seatNumber: num,
      status: 'available' as const,
      lockedByUid: null,
    })),
    ...[1, 2, 3].map((num) => ({
      seatId: `${prefix}-A-0${num}`,
      matchId: match.matchId,
      standName: match.awayStandName,
      assignedClubId: awayClub.clubId,
      block: 'A1',
      row: 'R1',
      seatNumber: num,
      status: 'available' as const,
      lockedByUid: null,
    })),
  ];
}
