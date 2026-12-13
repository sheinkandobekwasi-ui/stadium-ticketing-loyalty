import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileSignature,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { BentoCard, KpiBentoCard, StatusBadge } from '../components/BentoCard';
import { ClubLogoUploader } from '../components/ClubLogoUploader';
import type { DashboardPageKey, OverviewSubTabKey } from '../components/LayoutShell';
import { useAuth } from '../context/AuthContext';
import { useTicketing } from '../context/TicketingContext';
import { saveClubLogoToBucket } from '../services/localLogoBucket';
import { formatDateTime, formatGHS } from '../utils/formatters';

const LOCAL_CREST_OPTIONS = [
  { label: 'BlackStar Default Shield', path: '/assets/brand-crest.svg' },
  { label: 'Accra Hearts Crest', path: '/assets/clubs/hearts-of-oak.svg' },
  { label: 'Asante Kotoko Crest', path: '/assets/clubs/asante-kotoko.svg' },
  { label: 'Medeama Mauve Crest', path: '/assets/clubs/medeama-sc.svg' },
  { label: 'Dreams Emerald Crest', path: '/assets/clubs/dreams-fc.svg' },
  { label: 'Samartex Timber Crest', path: '/assets/clubs/samartex.svg' },
  { label: 'Nations Eagle Crest', path: '/assets/clubs/nations-fc.svg' },
];

export const ClubsLiabilityPage: React.FC<{
  onNavigate?: (page: DashboardPageKey, overviewTab?: OverviewSubTabKey) => void;
}> = ({ onNavigate }) => {
  const { snapshot, registerClub, moderateRecord, notify } = useTicketing();
  const { session, permissions } = useAuth();

  const [clubName, setClubName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [designatedStand, setDesignatedStand] = useState('North East Wing');
  const [crestAsset, setCrestAsset] = useState('/assets/brand-crest.svg');
  const [primaryColor, setPrimaryColor] = useState('#006B3F');
  const [agreedToLiability, setAgreedToLiability] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!snapshot) return null;

  const compliantCount = snapshot.clubs.filter((c) => c.agreedToLiability).length;
  const totalTaxOwed = snapshot.clubs.reduce((sum, c) => sum + c.totalDamageTaxOwed, 0);
  const totalClubRevenue = snapshot.clubs.reduce(
    (sum, c) => sum + (c.totalTicketRevenueGHS || 0),
    0
  );

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await registerClub({
        clubName,
        shortCode,
        designatedStand,
        crestAsset,
        primaryColor,
        agreedToLiability,
      });
      if (crestAsset.startsWith('data:image/')) {
        saveClubLogoToBucket(
          `club-${shortCode.trim().toLowerCase()}`,
          clubName.trim(),
          crestAsset
        );
      }
      setClubName('');
      setShortCode('');
      setCrestAsset('/assets/brand-crest.svg');
      setAgreedToLiability(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignPendingLiability = async (clubId: string, name: string) => {
    await moderateRecord({
      collection: 'clubs',
      recordId: clubId,
      patch: { agreedToLiability: true, status: 'active' },
      reason: `Signed Property-Damage Revenue-Taxing Agreement for ${name}`,
      moderatedBy: session?.fullName || 'Compliance Officer',
    });
  };

  const handleToggleSuspend = async (clubId: string, currentStatus?: string) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    await moderateRecord({
      collection: 'clubs',
      recordId: clubId,
      patch: { status: nextStatus },
      reason: `Club governance status changed to ${nextStatus}`,
      moderatedBy: session?.fullName || 'Compliance Officer',
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Club Onboarding &amp; Property-Damage Liability Portal
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Onboard Ghanaian clubs, assign segregated stadium stands, and enforce the binding
          Property-Damage Revenue-Taxing Agreement before ticket sales activate.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiBentoCard
          label="Registered Clubs"
          value={String(snapshot.clubs.length)}
          hint={`${compliantCount} liability-compliant clubs`}
          icon={Building2}
          accent="indigo"
        />
        <KpiBentoCard
          label="Gross Club Ticket Revenue"
          value={formatGHS(totalClubRevenue)}
          hint="Combined stand revenue across seasons"
          icon={Wallet}
          accent="emerald"
        />
        <KpiBentoCard
          label="Damage Taxes Owed"
          value={formatGHS(totalTaxOwed)}
          hint="Auto-deductible from club match settlements"
          icon={AlertTriangle}
          accent="rose"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Club Onboarding Form */}
        <BentoCard
          className="lg:col-span-5"
          title="Register Club &amp; Liability Contract"
          subtitle="Clubs must accept damage revenue-taxation prior to activation"
          action={
            <StatusBadge
              tone={permissions.canManageClubs ? 'emerald' : 'slate'}
              onClick={() => onNavigate?.('governance')}
              title="View officer role & permissions in Storage & Governance"
            >
              {permissions.canManageClubs ? 'Compliance Write' : 'Read Only'}
            </StatusBadge>
          }
        >
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Club Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Aduana Stars FC"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Short Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={5}
                  placeholder="ADU"
                  value={shortCode}
                  onChange={(e) => setShortCode(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Designated Fandom Stand
              </label>
              <input
                type="text"
                required
                value={designatedStand}
                onChange={(e) => setDesignatedStand(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Preset Crest Asset
                </label>
                <select
                  value={crestAsset.startsWith('data:image/') ? '__custom__' : crestAsset}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setCrestAsset(e.target.value);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {crestAsset.startsWith('data:image/') && (
                    <option value="__custom__">Uploaded Custom Logo (Local)</option>
                  )}
                  {LOCAL_CREST_OPTIONS.map((opt) => (
                    <option key={opt.path} value={opt.path}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Stand Accent Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-500">{primaryColor}</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Upload Local Club Logo (Saved in Browser Storage)
              </label>
              <ClubLogoUploader
                value={crestAsset}
                bucketKey={`draft-${shortCode.trim().toLowerCase() || 'club'}`}
                clubLabel={clubName.trim() || 'New Club Crest'}
                defaultAsset="/assets/brand-crest.svg"
                disabled={!permissions.canManageClubs}
                onChange={(dataUrl) => {
                  setCrestAsset(dataUrl);
                }}
              />
            </div>

            {/* Binding Legal Terms Box */}
            <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
                <FileSignature className="w-4 h-4 shrink-0" />
                Mandatory Property-Damage Revenue-Taxing Agreement
              </div>
              <p className="text-[11px] leading-relaxed text-amber-900/80 dark:text-amber-200/80">
                By onboarding, the Club irrevocably authorizes the National Sports Authority
                (NSA) &amp; Stadium Governance Board to automatically assess and deduct 100% of
                verified seat, barrier, or stand property-damage repair costs (in GH₵) directly
                from the Club&apos;s matchday ticket revenue settlement whenever damage occurs inside
                its designated fandom stand or is linked to a ticket bearing the Club&apos;s affiliation.
              </p>
              <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={agreedToLiability}
                  onChange={(e) => setAgreedToLiability(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Club executives accept the binding Property-Damage Revenue-Taxing Agreement.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={!permissions.canManageClubs || submitting}
              className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 text-sm transition"
            >
              {submitting ? 'Onboarding Club...' : 'Onboard Club & Activate Stand'}
            </button>
          </form>
        </BentoCard>

        {/* Registered Clubs & Revenue-Tax Ledger */}
        <BentoCard
          className="lg:col-span-7"
          title="Registered Clubs &amp; Revenue-Tax Ledger"
          subtitle="Per-club stand assignments, liability compliance, and GH₵ damage deductions"
        >
          <div className="space-y-3">
            {snapshot.clubs.map((club) => {
              const gross = club.totalTicketRevenueGHS || 0;
              const tax = club.totalDamageTaxOwed || 0;
              const netPayout = Math.max(0, gross - tax);

              return (
                <div
                  key={club.clubId}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <img
                      src={club.crestAsset}
                      alt={club.clubName}
                      className="h-12 w-12 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {club.clubName}
                        </h3>
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          {club.shortCode}
                        </span>
                        {club.agreedToLiability ? (
                          <StatusBadge tone={club.status === 'suspended' ? 'rose' : 'emerald'}>
                            <ShieldCheck className="w-3 h-3" />
                            {club.status === 'suspended' ? 'Suspended' : 'Liability Signed'}
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="amber">Pending Agreement</StatusBadge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        Stand: <strong>{club.designatedStand}</strong>
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Accepted: {formatDateTime(club.liabilityAcceptedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    <div className="grid grid-cols-3 sm:flex sm:items-center gap-3 text-xs">
                      <div>
                        <span className="block text-[10px] uppercase text-slate-400">Gross</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatGHS(gross)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-rose-500">Tax Owed</span>
                        <span className="font-bold text-rose-600 dark:text-rose-400">
                          {formatGHS(tax)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-emerald-500">Net</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatGHS(netPayout)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <ClubLogoUploader
                        compact
                        value={club.crestAsset}
                        bucketKey={club.clubId}
                        clubLabel={club.clubName}
                        disabled={!permissions.canManageClubs}
                        onChange={async (dataUrl) => {
                          await moderateRecord({
                            collection: 'clubs',
                            recordId: club.clubId,
                            patch: { crestAsset: dataUrl },
                            reason: `Updated local club crest for ${club.clubName}`,
                            moderatedBy: session?.fullName || 'Compliance Officer',
                          });
                          notify('success', `Saved local logo for ${club.clubName}.`);
                        }}
                      />
                      {!club.agreedToLiability ? (
                        <button
                          type="button"
                          disabled={!permissions.canManageClubs}
                          onClick={() => void handleSignPendingLiability(club.clubId, club.clubName)}
                          className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Record Signed Agreement
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!permissions.canManageClubs}
                          onClick={() => void handleToggleSuspend(club.clubId, club.status)}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
                        >
                          {club.status === 'suspended' ? 'Reactivate Club' : 'Suspend Club'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>
      </div>
    </div>
  );
};
