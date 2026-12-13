import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, isFirebaseEnabled, USE_FIREBASE } from '../firebase/config';
import type { AdminRole, AdminSession, SupporterUser } from '../types/ticketing';

const SESSION_STORAGE_KEY = 'bsg_admin_session_v1';

const VALID_ADMIN_ROLES: AdminRole[] = [
  'Super Admin',
  'Discipline Auditor',
  'Matchday Gate Officer',
  'Club Compliance Officer',
];

export interface DemoAdminProfile {
  role: AdminRole;
  label: string;
  fullName: string;
  email: string;
  badgeCode: string;
  description: string;
}

export const DEMO_ADMIN_PROFILES: DemoAdminProfile[] = [
  {
    role: 'Super Admin',
    label: 'Super Admin',
    fullName: 'Nii Armah Tagoe',
    email: 'superadmin@blackstargate.gh',
    badgeCode: 'NSA-GOV-001',
    description:
      'Full governance across clubs, liability taxes, gate check-ins, and record moderation.',
  },
  {
    role: 'Discipline Auditor',
    label: 'Discipline Auditor',
    fullName: 'Kwabena Mensah-Bonsu',
    email: 'auditor@blackstargate.gh',
    badgeCode: 'NSA-AUD-014',
    description:
      'Post-match seat damage audits, ticket flagging, and club GH₵ tax assessment.',
  },
  {
    role: 'Matchday Gate Officer',
    label: 'Gate Officer',
    fullName: 'Serwaa Boateng',
    email: 'gate@blackstargate.gh',
    badgeCode: 'NSA-GTE-088',
    description:
      'Stadium turnstile QR verification, attendance logging, and loyalty point awards.',
  },
  {
    role: 'Club Compliance Officer',
    label: 'Club Compliance Officer',
    fullName: 'Kojo Owusu-Ansah',
    email: 'compliance@blackstargate.gh',
    badgeCode: 'NSA-CLB-021',
    description:
      'Club onboarding, designated fandom stands, and property-damage liability contracts.',
  },
];

interface RolePermissions {
  canManageClubs: boolean;
  canAuditDamage: boolean;
  canVerifyGate: boolean;
  canModerateRecords: boolean;
}

interface AuthContextValue {
  session: AdminSession | null;
  authLoading: boolean;
  authError: string | null;
  permissions: RolePermissions;
  clearAuthError: () => void;
  signInWithEmail: (
    email: string,
    password: string,
    role?: AdminRole
  ) => Promise<void>;
  signInDemoAdmin: (role: AdminRole, emailOverride?: string) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function resolveAdminRole(userDoc: Partial<SupporterUser>): AdminRole | null {
  if (userDoc.adminRole && VALID_ADMIN_ROLES.includes(userDoc.adminRole)) {
    return userDoc.adminRole;
  }
  if (userDoc.role === 'admin') {
    return 'Super Admin';
  }
  return null;
}

function inferRoleFromEmail(email: string, fallback: AdminRole = 'Super Admin'): AdminRole {
  const lower = email.toLowerCase();
  if (lower.includes('audit')) return 'Discipline Auditor';
  if (lower.includes('gate')) return 'Matchday Gate Officer';
  if (lower.includes('compliance')) return 'Club Compliance Officer';
  return fallback;
}

function buildLocalSession(role: AdminRole, emailOverride?: string): AdminSession {
  const profile =
    DEMO_ADMIN_PROFILES.find((p) => p.role === role) || DEMO_ADMIN_PROFILES[0];
  const cleanEmail = emailOverride?.trim() || profile.email;
  const emailName = cleanEmail.split('@')[0];
  const formattedName =
    emailOverride?.trim() && cleanEmail.toLowerCase() !== profile.email
      ? emailName
          .split(/[._-]/)
          .filter(Boolean)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(' ') || profile.fullName
      : profile.fullName;

  return {
    adminId: `local-${profile.badgeCode.toLowerCase()}`,
    fullName: formattedName,
    email: cleanEmail,
    role: profile.role,
    badgeCode: profile.badgeCode,
    signedInAt: new Date().toISOString(),
  };
}

function readStoredLocalSession(): AdminSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (
      parsed &&
      typeof parsed.adminId === 'string' &&
      typeof parsed.fullName === 'string' &&
      typeof parsed.email === 'string' &&
      parsed.role &&
      VALID_ADMIN_ROLES.includes(parsed.role)
    ) {
      return parsed as AdminSession;
    }
  } catch {
    // Ignore invalid stored session
  }
  return null;
}

function persistLocalSession(session: AdminSession | null): void {
  try {
    if (session) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function verifyAdminUserProfile(
  firebaseUser: FirebaseUser
): Promise<AdminSession> {
  if (!db) {
    throw new Error('Cloud Firestore is not configured.');
  }
  const profileSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
  if (!profileSnap.exists()) {
    throw new Error(
      `Authenticated as ${firebaseUser.email || firebaseUser.uid}, but no admin profile document exists at users/${firebaseUser.uid}.`
    );
  }
  const userData = profileSnap.data() as Partial<SupporterUser>;
  const resolvedRole = resolveAdminRole(userData);
  if (!resolvedRole) {
    throw new Error(
      `Account ${firebaseUser.email || firebaseUser.uid} does not have governance admin privileges in users/${firebaseUser.uid}.`
    );
  }
  if (userData.accountStatus === 'suspended') {
    throw new Error('This governance officer account is currently suspended.');
  }

  return {
    adminId: firebaseUser.uid,
    fullName:
      userData.fullName ||
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'Governance Officer',
    email: firebaseUser.email || userData.email || 'admin@blackstargate.gh',
    role: resolvedRole,
    badgeCode: userData.badgeCode || `NSA-${resolvedRole.slice(0, 3).toUpperCase()}-01`,
    signedInAt: new Date().toISOString(),
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [session, setSession] = useState<AdminSession | null>(() =>
    USE_FIREBASE ? null : readStoredLocalSession()
  );
  const [authLoading, setAuthLoading] = useState<boolean>(
    USE_FIREBASE && isFirebaseEnabled
  );
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!USE_FIREBASE || !isFirebaseEnabled || !auth) {
      setAuthLoading(false);
      return;
    }

    const firebaseAuth = auth;
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (firebaseUser) => {
      if (!firebaseUser) {
        setSession(null);
        setAuthLoading(false);
        return;
      }

      try {
        const verifiedSession = await verifyAdminUserProfile(firebaseUser);
        setSession(verifiedSession);
        setAuthError(null);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to verify admin privileges in Firestore.';
        setAuthError(message);
        setSession(null);
        await firebaseSignOut(firebaseAuth);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const clearAuthError = () => setAuthError(null);

  const signInDemoAdmin = (role: AdminRole, emailOverride?: string) => {
    const nextSession = buildLocalSession(role, emailOverride);
    persistLocalSession(nextSession);
    setAuthError(null);
    setSession(nextSession);
  };

  const signInWithEmail = async (
    email: string,
    password: string,
    preferredRole?: AdminRole
  ) => {
    if (!USE_FIREBASE) {
      const targetRole = preferredRole || inferRoleFromEmail(email);
      const nextSession = buildLocalSession(targetRole, email);
      persistLocalSession(nextSession);
      setAuthError(null);
      setSession(nextSession);
      return;
    }

    if (!isFirebaseEnabled || !auth || !db) {
      const msg =
        'Firebase environment keys are not configured. Copy .env.example to .env and add your VITE_FIREBASE_* values.';
      setAuthError(msg);
      throw new Error(msg);
    }

    setAuthError(null);
    setAuthLoading(true);
    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      const verifiedSession = await verifyAdminUserProfile(credential.user);
      setSession(verifiedSession);
    } catch (err) {
      if (auth.currentUser) {
        await firebaseSignOut(auth);
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Firebase Authentication sign-in failed.';
      setAuthError(message);
      setSession(null);
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  const signOut = async () => {
    persistLocalSession(null);
    if (USE_FIREBASE && auth) {
      await firebaseSignOut(auth);
    }
    setSession(null);
    setAuthError(null);
  };

  const permissions = useMemo<RolePermissions>(() => {
    const role = session?.role;
    if (!role) {
      return {
        canManageClubs: false,
        canAuditDamage: false,
        canVerifyGate: false,
        canModerateRecords: false,
      };
    }
    if (role === 'Super Admin') {
      return {
        canManageClubs: true,
        canAuditDamage: true,
        canVerifyGate: true,
        canModerateRecords: true,
      };
    }
    return {
      canManageClubs: role === 'Club Compliance Officer',
      canAuditDamage: role === 'Discipline Auditor',
      canVerifyGate: role === 'Matchday Gate Officer',
      canModerateRecords:
        role === 'Discipline Auditor' || role === 'Club Compliance Officer',
    };
  }, [session]);

  return (
    <AuthContext.Provider
      value={{
        session,
        authLoading,
        authError,
        permissions,
        clearAuthError,
        signInWithEmail,
        signInDemoAdmin,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
