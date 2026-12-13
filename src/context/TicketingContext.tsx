import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { USE_FIREBASE } from '../firebase/config';
import { getTicketingRepository } from '../services/repositoryFactory';
import type { TicketingWebRepository } from '../services/ticketingWebRepository';
import type {
  AuditDamagedSeatInput,
  CreateMatchInput,
  GateCheckInInput,
  IssueIdentityTicketInput,
  ModerateRecordInput,
  RegisterClubInput,
  RepositorySnapshot,
  TicketRecord,
  UpdateIssuedTicketInput,
} from '../types/ticketing';
import { useAuth } from './AuthContext';

export interface ToastNotice {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface TicketingContextValue {
  snapshot: RepositorySnapshot | null;
  loading: boolean;
  seeding: boolean;
  toast: ToastNotice | null;
  dismissToast: () => void;
  notify: (type: ToastNotice['type'], message: string) => void;
  refresh: () => Promise<void>;
  seedDemoFirestore: () => Promise<void>;
  registerClub: (input: RegisterClubInput) => Promise<void>;
  auditDamagedSeat: (input: AuditDamagedSeatInput) => Promise<void>;
  recordGateCheckIn: (input: GateCheckInInput) => Promise<void>;
  moderateRecord: (input: ModerateRecordInput) => Promise<void>;
  createMatch: (input: CreateMatchInput) => Promise<void>;
  issueTicket: (input: IssueIdentityTicketInput) => Promise<TicketRecord>;
  updateTicket: (input: UpdateIssuedTicketInput) => Promise<TicketRecord>;
}

const TicketingContext = createContext<TicketingContextValue | undefined>(undefined);

const ticketingRepository: TicketingWebRepository = getTicketingRepository();

export const TicketingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { session } = useAuth();
  const [snapshot, setSnapshot] = useState<RepositorySnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [seeding, setSeeding] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const notify = useCallback((type: ToastNotice['type'], message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refresh = useCallback(async () => {
    if (!session) {
      setSnapshot(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await ticketingRepository.getSnapshot();
      setSnapshot(data);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to load stadium governance data.';
      notify('error', message);
    } finally {
      setLoading(false);
    }
  }, [session, notify]);

  useEffect(() => {
    if (session) {
      void refresh();
    } else {
      setSnapshot(null);
      setLoading(false);
    }
  }, [session, refresh]);

  const seedDemoFirestore = async () => {
    setSeeding(true);
    try {
      const data = await ticketingRepository.seedDemoFirestoreData();
      setSnapshot(data);
      notify(
        'success',
        `Demo Ghanaian clubs, matches, seats, supporters, tickets, and incidents loaded (${USE_FIREBASE ? 'Cloud Firestore' : 'Local Storage'}).`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to seed demo governance data.';
      notify('error', message);
      throw err;
    } finally {
      setSeeding(false);
    }
  };

  const registerClub = async (input: RegisterClubInput) => {
    try {
      const club = await ticketingRepository.registerClubWithLiability(input);
      await refresh();
      notify(
        'success',
        `${club.clubName} (${club.shortCode}) onboarded with signed Property-Damage Liability Agreement.`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to register club.';
      notify('error', message);
      throw err;
    }
  };

  const auditDamagedSeat = async (input: AuditDamagedSeatInput) => {
    try {
      const result = await ticketingRepository.auditDamagedSeat(input);
      await refresh();
      notify(
        'success',
        `Incident ${result.incident.incidentId} logged for ${result.incident.seatId}. ${result.updatedClub.clubName} taxed GH₵ ${result.incident.repairCostGHS.toLocaleString()}.`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to log seat damage.';
      notify('error', message);
      throw err;
    }
  };

  const recordGateCheckIn = async (input: GateCheckInInput) => {
    try {
      const result = await ticketingRepository.recordGateCheckInAndLoyalty(input);
      await refresh();
      notify(
        'success',
        `Gate cleared for ${result.attendanceLog.occupantName}. +${result.attendanceLog.pointsAwarded} pts awarded (${result.updatedSupporter.loyaltyTier}).`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gate check-in failed.';
      notify('error', message);
      throw err;
    }
  };

  const moderateRecord = async (input: ModerateRecordInput) => {
    try {
      const next = await ticketingRepository.moderateRecord(input);
      setSnapshot(next);
      notify('success', `Record ${input.recordId} updated (${input.reason}).`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Moderation failed.';
      notify('error', message);
      throw err;
    }
  };

  const createMatch = async (input: CreateMatchInput) => {
    try {
      const match = await ticketingRepository.createMatchWithSeats(input);
      await refresh();
      notify(
        'success',
        `Match ${match.matchId} scheduled at ${match.venue} with segregated seats.`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to create match.';
      notify('error', message);
      throw err;
    }
  };

  const issueTicket = async (input: IssueIdentityTicketInput): Promise<TicketRecord> => {
    try {
      const ticket = await ticketingRepository.issueIdentityBoundTicket(input);
      await refresh();
      notify(
        'success',
        `Identity-bound ticket ${ticket.ticketId} locked & issued for ${ticket.occupantName} (${ticket.seatId}).`
      );
      return ticket;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to issue ticket.';
      notify('error', message);
      throw err;
    }
  };

  const updateTicket = async (input: UpdateIssuedTicketInput): Promise<TicketRecord> => {
    try {
      const updated = await ticketingRepository.updateIssuedTicket(input);
      await refresh();
      notify(
        'success',
        `Ticket ${updated.ticketId} updated (${updated.occupantName} • ${updated.seatId}).`
      );
      return updated;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to update ticket.';
      notify('error', message);
      throw err;
    }
  };

  return (
    <TicketingContext.Provider
      value={{
        snapshot,
        loading,
        seeding,
        toast,
        dismissToast,
        notify,
        refresh,
        seedDemoFirestore,
        registerClub,
        auditDamagedSeat,
        recordGateCheckIn,
        moderateRecord,
        createMatch,
        issueTicket,
        updateTicket,
      }}
    >
      {children}
    </TicketingContext.Provider>
  );
};

export function useTicketing(): TicketingContextValue {
  const ctx = useContext(TicketingContext);
  if (!ctx) {
    throw new Error('useTicketing must be used inside TicketingProvider');
  }
  return ctx;
}
