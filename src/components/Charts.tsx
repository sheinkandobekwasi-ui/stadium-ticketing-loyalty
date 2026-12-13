import React, { useState } from 'react';
import type { ClubRecord, MatchRecord, SeatRecord, TransactionRecord } from '../types/ticketing';
import { formatGHS } from '../utils/formatters';

interface MatchChartDatum {
  label: string;
  venue: string;
  revenueGHS: number;
  soldSeats: number;
  totalSeats: number;
  checkedIn: number;
}

export const MatchRevenueBarChart: React.FC<{
  matches: MatchRecord[];
  clubs: ClubRecord[];
  seats: SeatRecord[];
  transactions: TransactionRecord[];
  checkedInByMatch: Record<string, number>;
}> = ({ matches, clubs, seats, transactions, checkedInByMatch }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const data: MatchChartDatum[] = matches.map((m) => {
    const home = clubs.find((c) => c.clubId === m.homeClubId)?.shortCode || 'HOME';
    const away = clubs.find((c) => c.clubId === m.awayClubId)?.shortCode || 'AWAY';
    const matchSeats = seats.filter((s) => s.matchId === m.matchId);
    const soldSeats = matchSeats.filter((s) => s.status === 'sold').length;
    const revenueGHS = transactions
      .filter((t) => t.matchId === m.matchId && t.paymentStatus === 'paid')
      .reduce((sum, t) => sum + t.totalAmountGHS, 0);

    return {
      label: `${home} vs ${away}`,
      venue: m.venue,
      revenueGHS,
      soldSeats,
      totalSeats: matchSeats.length || 1,
      checkedIn: checkedInByMatch[m.matchId] || 0,
    };
  });

  const maxRev = Math.max(...data.map((d) => d.revenueGHS), 100);
  const maxAtt = Math.max(...data.map((d) => Math.max(d.soldSeats, d.checkedIn)), 4);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Match Revenue (GH₵)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
            Seats Sold
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
            Gate Verified
          </span>
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {data[hoveredIdx].label}: {formatGHS(data[hoveredIdx].revenueGHS)} •{' '}
            {data[hoveredIdx].soldSeats}/{data[hoveredIdx].totalSeats} seats •{' '}
            {data[hoveredIdx].checkedIn} gate scans
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3">
        {data.map((item, idx) => {
          const revPct = Math.max(8, Math.round((item.revenueGHS / maxRev) * 100));
          const soldPct = Math.max(8, Math.round((item.soldSeats / maxAtt) * 100));
          const checkPct = Math.max(4, Math.round((item.checkedIn / maxAtt) * 100));

          return (
            <div
              key={item.label + idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 transition hover:border-emerald-300 dark:hover:border-emerald-700"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                    {item.venue}
                  </span>
                </div>
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {formatGHS(item.revenueGHS)}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-16 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Revenue
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                      style={{ width: `${revPct}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-16 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Sold ({item.soldSeats})
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-500"
                      style={{ width: `${soldPct}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-16 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Gate ({item.checkedIn})
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all duration-500"
                      style={{ width: `${checkPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const StandOccupancyMeter: React.FC<{
  clubs: ClubRecord[];
  seats: SeatRecord[];
}> = ({ clubs, seats }) => {
  const standStats = clubs
    .filter((c) => c.agreedToLiability)
    .map((club) => {
      const clubSeats = seats.filter((s) => s.assignedClubId === club.clubId);
      const sold = clubSeats.filter((s) => s.status === 'sold').length;
      const locked = clubSeats.filter((s) => s.status === 'locked').length;
      const total = clubSeats.length;
      const occupancyPct = total > 0 ? Math.round(((sold + locked) / total) * 100) : 0;

      return {
        club,
        sold,
        locked,
        total,
        occupancyPct,
      };
    });

  return (
    <div className="space-y-3">
      {standStats.map(({ club, sold, locked, total, occupancyPct }) => (
        <div
          key={club.clubId}
          className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={club.crestAsset}
                alt={club.clubName}
                className="h-7 w-7 rounded-lg object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {club.designatedStand}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {club.clubName} • {sold} sold, {locked} locked / {total} seats
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 shrink-0">
              {occupancyPct}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${occupancyPct}%`,
                backgroundColor: club.primaryColor || '#006B3F',
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export const StadiumStandDiagramCard: React.FC<{
  clubs: ClubRecord[];
  seats: SeatRecord[];
}> = ({ clubs, seats }) => {
  const clubFor = (standFragment: string) =>
    clubs.find((c) => c.designatedStand.toLowerCase().includes(standFragment.toLowerCase()));

  const countStand = (standFragment: string) => {
    const matchSeats = seats.filter((s) =>
      s.standName.toLowerCase().includes(standFragment.toLowerCase())
    );
    const sold = matchSeats.filter((s) => s.status === 'sold').length;
    return `${sold}/${matchSeats.length}`;
  };

  const northClub = clubFor('North');
  const southClub = clubFor('South');
  const eastClub = clubFor('East');
  const westClub = clubFor('West');

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 p-4 text-white overflow-hidden">
        <div className="grid grid-cols-1 gap-2.5">
          {/* North Stand */}
          <div className="rounded-xl bg-blue-900/80 border border-amber-400/50 px-3 py-2 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              {northClub && (
                <img src={northClub.crestAsset} alt={northClub.shortCode} className="w-5 h-5" />
              )}
              <span className="font-semibold">
                North Stand — {northClub?.clubName || 'Home Wing'}
              </span>
            </div>
            <span className="font-mono text-amber-300">{countStand('North')}</span>
          </div>

          {/* Middle Pitch + West/East */}
          <div className="grid grid-cols-12 gap-2.5 items-stretch">
            <div className="col-span-3 rounded-xl bg-emerald-950/90 border border-emerald-500/40 p-2 flex flex-col justify-between text-[11px]">
              <span className="font-semibold text-emerald-300">West Family</span>
              <span className="text-slate-300 truncate">{westClub?.shortCode || 'DRM'}</span>
              <span className="font-mono text-emerald-200">{countStand('West')}</span>
            </div>

            <div className="col-span-6 rounded-xl bg-emerald-800/80 border-2 border-emerald-300/60 p-3 flex flex-col items-center justify-center min-h-[96px]">
              <div className="w-12 h-12 rounded-full border border-emerald-200/70 flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-amber-300" />
              </div>
              <span className="mt-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-100">
                Fandom-Segregated Pitch Bowl
              </span>
            </div>

            <div className="col-span-3 rounded-xl bg-violet-950/90 border border-violet-400/40 p-2 flex flex-col justify-between text-[11px] text-right">
              <span className="font-semibold text-violet-300">East Stand</span>
              <span className="text-slate-300 truncate">{eastClub?.shortCode || 'MED'}</span>
              <span className="font-mono text-violet-200">{countStand('East')}</span>
            </div>
          </div>

          {/* South Stand */}
          <div className="rounded-xl bg-red-900/80 border border-amber-400/50 px-3 py-2 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              {southClub && (
                <img src={southClub.crestAsset} alt={southClub.shortCode} className="w-5 h-5" />
              )}
              <span className="font-semibold">
                South Stand — {southClub?.clubName || 'Away Wing'}
              </span>
            </div>
            <span className="font-mono text-amber-300">{countStand('South')}</span>
          </div>
        </div>
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
        <span>Segregation enforced: supporters only lock seats inside their club&apos;s stand.</span>
        <a
          href="/assets/stadium-stand-diagram.svg"
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          Open SVG blueprint
        </a>
      </p>
    </div>
  );
};
