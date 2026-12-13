import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

/**
 * Optional Firebase Adapter Toggle
 *
 * Set `USE_FIREBASE = true` once your Firebase Auth admin users and
 * Cloud Firestore security rules are ready to reconnect to live Cloud Firestore.
 * When `false` (default), the dashboard runs cleanly on local browser storage.
 */
export const USE_FIREBASE = false;

export interface FirebaseEnvStatus {
  useFirebase: boolean;
  isConfigured: boolean;
  isEnabled: boolean;
  missingKeys: string[];
  projectId: string | null;
}

const REQUIRED_ENV_ENTRIES = [
  { key: 'VITE_FIREBASE_API_KEY', value: import.meta.env.VITE_FIREBASE_API_KEY },
  { key: 'VITE_FIREBASE_AUTH_DOMAIN', value: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN },
  { key: 'VITE_FIREBASE_PROJECT_ID', value: import.meta.env.VITE_FIREBASE_PROJECT_ID },
  {
    key: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
    value: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  },
  { key: 'VITE_FIREBASE_APP_ID', value: import.meta.env.VITE_FIREBASE_APP_ID },
] as const;

function isValidEnvValue(val: string | undefined): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('your_')) return false;
  return true;
}

export const missingFirebaseEnvVars: string[] = REQUIRED_ENV_ENTRIES.filter(
  (entry) => !isValidEnvValue(entry.value)
).map((entry) => entry.key);

export const isFirebaseConfigured = missingFirebaseEnvVars.length === 0;
export const isFirebaseEnabled = USE_FIREBASE && isFirebaseConfigured;

export function getFirebaseConfigStatus(): FirebaseEnvStatus {
  return {
    useFirebase: USE_FIREBASE,
    isConfigured: isFirebaseConfigured,
    isEnabled: isFirebaseEnabled,
    missingKeys: missingFirebaseEnvVars,
    projectId: isValidEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID)
      ? import.meta.env.VITE_FIREBASE_PROJECT_ID.trim()
      : null,
  };
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let firebaseApp: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseEnabled) {
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
}

export { firebaseApp, auth, db };
