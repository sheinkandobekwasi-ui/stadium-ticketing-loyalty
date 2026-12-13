import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { BentoCard, KpiBentoCard, StatusBadge } from '../components/BentoCard';
import type { DashboardPageKey, OverviewSubTabKey } from '../components/LayoutShell';
import { DEMO_ADMIN_PROFILES, useAuth } from '../context/AuthContext';
import { useTicketing } from '../context/TicketingContext';
import { USE_FIREBASE } from '../firebase/config';
import {
  clearClubLogoBucket,
  getClubLogoBucketStats,
  listStoredClubLogos,
} from '../services/localLogoBucket';
import { formatDateTime } from '../utils/formatters';

const SNAPSHOT_STORAGE_KEY = 'bsg_ticketing_snapshot_v1';

export const GovernancePage: React.FC<{
  onNavigate: (page: DashboardPageKey, overviewTab?: OverviewSubTabKey) => void;
}> = ({ onNavigate }) => {
  const { snapshot, seeding, seedDemoFirestore, refresh, notify } = useTicketing();
  const { session, permissions, signInDemoAdmin } = useAuth();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [logoTick, setLogoTick] = useState(0);

  const storageMetrics = useMemo(() => {
    void logoTick;
    let snapshotBytes = 0;
    try {
      const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
      snapshotBytes = raw ? raw.length : 0;
    } catch {
      snapshotBytes = 0;
    }
    const logoStats = getClubLogoBucketStats();
    const logoEntries = listStoredClubLogos();
    return {
      snapshotKB: (snapshotBytes / 1024).toFixed(1),
      logoCount: logoStats.count,
      logoKB: (logoStats.totalBytes / 1024).toFixed(1),
      logoEntries,
    };
  }, [snapshot, logoTick]);

  const handleExportBackup = () => {
    if (!snapshot) return;
    const payload = JSON.stringify(snapshot, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stadium-governance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Exported local governance ledger backup (.json).');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const requiredKeys = [
        'users',
        'clubs',
        'matches',
        'seats',
        'tickets',
        'transactions',
        'attendance_logs',
        'seat_incidents',
      ];
      const valid = requiredKeys.every((k) => Array.isArray(parsed[k]));
      if (!valid) {
        throw new Error('Invalid governance JSON structure.');
      }
      window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(parsed));
      await refresh();
      notify('success', `Imported governance snapshot from ${file.name}.`);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Unable to import JSON backup.'
      );
    }
  };

  const handleClearLogoBucket = () => {
    clearClubLogoBucket();
    setLogoTick((t) => t + 1);
    notify('info', 'Cleared cached custom club logo uploads from localStorage bucket.');
  };

  if (!snapshot) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Local Storage &amp; Governance Controls
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Inspect browser persistence, manage the local club logo upload bucket, export or
          restore JSON ledgers, and verify officer governance permissions.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiBentoCard
          label="Storage Engine"
          value={USE_FIREBASE ? 'Firestore' : 'LocalStorage'}
          hint={`${storageMetrics.snapshotKB} KB ledger footprint`}
          icon={HardDrive}
          accent="emerald"
          trend="Zero Cloud Cost"
        />
        <KpiBentoCard
          label="Club Logo Bucket"
          value={String(storageMetrics.logoCount)}
          hint={`${storageMetrics.logoKB} KB cached Base64 crests`}
          icon={ImageIcon}
          accent="indigo"
          onClick={() => onNavigate('clubs')}
        />
        <KpiBentoCard
          label="Tracked Records"
          value={String(
            snapshot.tickets.length +
              snapshot.matches.length +
              snapshot.clubs.length +
              snapshot.seat_incidents.length
          )}
          hint={`${snapshot.tickets.length} tickets • ${snapshot.matches.length} matches`}
          icon={Database}
          accent="amber"
          onClick={() => onNavigate('overview', 'matches')}
        />
        <KpiBentoCard
          label="Active Officer"
          value={session?.badgeCode || 'NSA-GOV'}
          hint={session?.role || 'Governance'}
          icon={ShieldCheck}
          accent="rose"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Local Persistence & Backup Controls */}
        <BentoCard
          className="lg:col-span-6"
          title="Browser Storage &amp; Ledger Backup"
          subtitle="All clubs, matches, seats, tickets, and QR records persist locally in browser storage"
          action={
            <StatusBadge tone="emerald">
              {USE_FIREBASE ? 'Firestore Live' : 'Local Storage Active'}
            </StatusBadge>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                <span className="text-[10px] uppercase text-slate-400 block">Clubs</span>
                <span className="text-base font-bold">{snapshot.clubs.length}</span>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                <span className="text-[10px] uppercase text-slate-400 block">Matches</span>
                <span className="text-base font-bold">{snapshot.matches.length}</span>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                <span className="text-[10px] uppercase text-slate-400 block">Tickets</span>
                <span className="text-base font-bold">{snapshot.tickets.length}</span>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                <span className="text-[10px] uppercase text-slate-400 block">Incidents</span>
                <span className="text-base font-bold">{snapshot.seat_incidents.length}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="rounded-2xl bg-slate-900 dark:bg-emerald-600 hover:opacity-95 text-white px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-2 transition"
              >
                <Download className="w-4 h-4" />
                Export JSON Backup
              </button>

              {!USE_FIREBASE && (
                <>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-2 transition"
                  >
                    <Upload className="w-4 h-4" />
                    Import JSON Backup
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={seeding}
                onClick={() => void seedDemoFirestore()}
                className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 transition"
              >
                <RefreshCw className={`w-4 h-4 ${seeding ? 'animate-spin' : ''}`} />
                {seeding ? 'Resetting...' : 'Reset Demo Governance Data'}
              </button>
            </div>

            {/* Uploaded Club Logo Bucket Preview */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Local Club Logo Upload Bucket ({storageMetrics.logoCount})
                </p>
                {storageMetrics.logoCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearLogoBucket}
                    className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Upload Cache
                  </button>
                )}
              </div>

              {storageMetrics.logoEntries.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No custom club logos uploaded yet. Upload club crests directly in Clubs &amp;
                  Liability or Matches.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {storageMetrics.logoEntries.map((entry) => (
                    <div
                      key={entry.key}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2 flex items-center gap-2"
                    >
                      <img
                        src={entry.dataUrl}
                        alt={entry.label}
                        className="h-8 w-8 rounded-lg bg-white dark:bg-slate-900 object-contain p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold truncate">{entry.label}</p>
                        <p className="text-[10px] text-slate-400">
                          {(entry.sizeBytes / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </BentoCard>

        {/* Governance Role & Permissions Matrix */}
        <BentoCard
          className="lg:col-span-6"
          title="Governance Role &amp; Permission Controls"
          subtitle="Active officer authorization across club liability, gate verification, and seat audits"
          action={<UserCog className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
        >
          <div className="space-y-4">
            {session && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {session.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {session.badgeCode} • {session.email}
                    </p>
                  </div>
                  <StatusBadge tone="emerald">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {session.role}
                  </StatusBadge>
                </div>
                <p className="text-[11px] text-slate-400">
                  Signed in: {formatDateTime(session.signedInAt)}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  label: 'Club Liability & Onboarding',
                  allowed: permissions.canManageClubs,
                  target: 'clubs' as DashboardPageKey,
                },
                {
                  label: 'Seat Damage Audit & Taxing',
                  allowed: permissions.canAuditDamage,
                  target: 'audit' as DashboardPageKey,
                },
                {
                  label: 'Turnstile Gate Verification',
                  allowed: permissions.canVerifyGate,
                  target: 'loyalty' as DashboardPageKey,
                },
                {
                  label: 'Matches & Ticket Moderation',
                  allowed: permissions.canModerateRecords,
                  target: 'moderation' as DashboardPageKey,
                },
              ].map((perm) => (
                <button
                  key={perm.label}
                  type="button"
                  onClick={() => onNavigate(perm.target)}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-emerald-400 p-3 flex items-center justify-between gap-2 text-left transition"
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {perm.label}
                  </span>
                  <StatusBadge tone={perm.allowed ? 'emerald' : 'slate'}>
                    {perm.allowed ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        Allowed
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        Read Only
                      </>
                    )}
                  </StatusBadge>
                </button>
              ))}
            </div>

            {!USE_FIREBASE && (
              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Quick Local Role Switcher
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_ADMIN_PROFILES.map((profile) => {
                    const isCurrent = session?.role === profile.role;
                    return (
                      <button
                        key={profile.role}
                        type="button"
                        onClick={() => {
                          signInDemoAdmin(profile.role);
                          notify('info', `Switched governance role to ${profile.role}.`);
                        }}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                          isCurrent
                            ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span>{profile.label}</span>
                          <span className="font-mono text-[10px] opacity-75">
                            {profile.badgeCode}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </BentoCard>
      </div>
    </div>
  );
};
