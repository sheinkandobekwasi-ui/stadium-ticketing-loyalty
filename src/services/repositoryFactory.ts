import { USE_FIREBASE } from '../firebase/config';
import { FirestoreTicketingRepository } from './firestoreTicketingRepository';
import { LocalTicketingRepository } from './localTicketingRepository';
import type { TicketingWebRepository } from './ticketingWebRepository';

let singletonRepository: TicketingWebRepository | null = null;

/**
 * Returns the active repository adapter:
 * - `LocalTicketingRepository` (`localStorage` + seed data) when `USE_FIREBASE = false`
 * - `FirestoreTicketingRepository` (Cloud Firestore) when `USE_FIREBASE = true`
 */
export function getTicketingRepository(): TicketingWebRepository {
  if (!singletonRepository) {
    singletonRepository = USE_FIREBASE
      ? new FirestoreTicketingRepository()
      : new LocalTicketingRepository();
  }
  return singletonRepository;
}
