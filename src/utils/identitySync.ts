import type {
  SupporterIdentityMatch,
  SupporterUser,
  TicketRecord,
} from '../types/ticketing';

/**
 * Normalize a Ghana Card ID (e.g., "gha-724819305-4" -> "GHA-724819305-4").
 */
export function normalizeGhanaCardId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Normalize a Ghanaian phone number to its 9-digit subscriber core
 * (e.g., "+233 24 412 8891" or "0244128891" -> "244128891").
 */
export function normalizeGhanaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('233') && digits.length >= 12) {
    return digits.slice(3);
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Search existing supporter records first, then historical ticket records,
 * for an exact match by Ghana Card ID or phone number.
 */
export function findSupporterMatchByIdentity(
  users: SupporterUser[],
  tickets: TicketRecord[],
  query: { ghanaCardId?: string; phone?: string }
): SupporterIdentityMatch | null {
  const cardQuery = normalizeGhanaCardId(query.ghanaCardId || '');
  const phoneQuery = normalizeGhanaPhone(query.phone || '');

  // 1. Check Ghana Card ID (exact match on non-dependent Ghana Cards)
  if (cardQuery.length >= 8 && !cardQuery.startsWith('DEP-')) {
    const matchedUser = users.find(
      (u) => normalizeGhanaCardId(u.ghanaCardId) === cardQuery
    );
    if (matchedUser) {
      return {
        uid: matchedUser.uid,
        fullName: matchedUser.fullName,
        ghanaCardId: matchedUser.ghanaCardId,
        phone: matchedUser.phone,
        source: 'supporter',
        matchedBy: 'ghanaCardId',
        loyaltyTier: matchedUser.loyaltyTier,
        accountStatus: matchedUser.accountStatus,
      };
    }

    const matchedTicket = tickets.find(
      (t) =>
        normalizeGhanaCardId(t.occupantGhanaCard) === cardQuery ||
        (t.guardianGhanaCard && normalizeGhanaCardId(t.guardianGhanaCard) === cardQuery)
    );
    if (matchedTicket) {
      const buyer = users.find((u) => u.uid === matchedTicket.buyerUid);
      const isGuardianCardMatch =
        matchedTicket.guardianGhanaCard &&
        normalizeGhanaCardId(matchedTicket.guardianGhanaCard) === cardQuery;
      return {
        uid: buyer?.uid || matchedTicket.buyerUid,
        fullName: isGuardianCardMatch
          ? buyer?.fullName || matchedTicket.occupantName
          : matchedTicket.occupantName,
        ghanaCardId: cardQuery,
        phone: buyer?.phone || matchedTicket.occupantPhone,
        source: 'ticket',
        matchedBy: 'ghanaCardId',
        loyaltyTier: buyer?.loyaltyTier,
        accountStatus: buyer?.accountStatus,
      };
    }
  }

  // 2. Check Phone number (require >= 9 normalized digits to avoid premature false positives)
  if (phoneQuery.length >= 9) {
    const matchedUser = users.find(
      (u) => normalizeGhanaPhone(u.phone) === phoneQuery
    );
    if (matchedUser) {
      return {
        uid: matchedUser.uid,
        fullName: matchedUser.fullName,
        ghanaCardId: matchedUser.ghanaCardId,
        phone: matchedUser.phone,
        source: 'supporter',
        matchedBy: 'phone',
        loyaltyTier: matchedUser.loyaltyTier,
        accountStatus: matchedUser.accountStatus,
      };
    }

    const matchedTicket = tickets.find(
      (t) => normalizeGhanaPhone(t.occupantPhone) === phoneQuery
    );
    if (matchedTicket) {
      const buyer = users.find((u) => u.uid === matchedTicket.buyerUid);
      return {
        uid: buyer?.uid || matchedTicket.buyerUid,
        fullName: buyer?.fullName || matchedTicket.occupantName,
        ghanaCardId: buyer?.ghanaCardId || matchedTicket.occupantGhanaCard,
        phone: matchedTicket.occupantPhone,
        source: 'ticket',
        matchedBy: 'phone',
        loyaltyTier: buyer?.loyaltyTier,
        accountStatus: buyer?.accountStatus,
      };
    }
  }

  return null;
}
