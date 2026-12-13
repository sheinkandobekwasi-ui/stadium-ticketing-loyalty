import type { SupporterUser } from '../types/ticketing';

export function formatGHS(amount: number, showDecimals = false): string {
  const formatted = new Intl.NumberFormat('en-GH', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(amount);
  return `GH₵ ${formatted}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export interface DelegationReadiness {
  afconScore: number;
  fifaWorldCupScore: number;
  afconEligible: boolean;
  fifaEligible: boolean;
}

/**
 * Computes AFCON & FIFA World Cup supporter delegation readiness scores (0–100)
 * based on verified matches attended, loyalty points, and clean standing.
 */
export function computeDelegationReadiness(user: SupporterUser): DelegationReadiness {
  const cleanFactor = user.accountStatus === 'flagged' ? 0.55 : user.accountStatus === 'suspended' ? 0 : 1;
  const rawAfcon = Math.min(
    100,
    Math.round(((user.loyaltyPoints / 1200) * 60 + (user.totalMatchesAttended / 12) * 40) * cleanFactor)
  );
  const rawFifa = Math.min(
    100,
    Math.round(((user.loyaltyPoints / 1600) * 60 + (user.totalMatchesAttended / 18) * 40) * cleanFactor)
  );

  return {
    afconScore: rawAfcon,
    fifaWorldCupScore: rawFifa,
    afconEligible: rawAfcon >= 70 && user.accountStatus !== 'flagged' && user.accountStatus !== 'suspended',
    fifaEligible: rawFifa >= 80 && user.loyaltyTier === 'Gold/VIP' && user.accountStatus !== 'flagged' && user.accountStatus !== 'suspended',
  };
}
