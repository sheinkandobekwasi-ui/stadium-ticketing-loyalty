import React, { useState } from 'react';
import { Download, Pencil, Printer, ShieldCheck, X } from 'lucide-react';
import type {
  ClubRecord,
  MatchRecord,
  SeatRecord,
  SupporterUser,
  TicketRecord,
} from '../types/ticketing';
import { formatDateTime, formatGHS } from '../utils/formatters';
import { buildTicketQrPayload } from '../utils/qrCodeGenerator';
import { downloadTicketPassPng } from '../utils/ticketExport';
import { StatusBadge } from './BentoCard';
import { QrCodeSvg } from './QrCodeSvg';

interface TicketPassModalProps {
  ticket: TicketRecord;
  match?: MatchRecord;
  seat?: SeatRecord;
  supportedClub?: ClubRecord;
  homeClub?: ClubRecord;
  awayClub?: ClubRecord;
  buyer?: SupporterUser;
  canEdit?: boolean;
  onEdit?: () => void;
  onClose: () => void;
}

export const TicketPassModal: React.FC<TicketPassModalProps> = ({
  ticket,
  match,
  seat,
  supportedClub,
  homeClub,
  awayClub,
  buyer,
  canEdit = false,
  onEdit,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);

  const qrPayload = buildTicketQrPayload(ticket);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadTicketPassPng({
        ticket,
        match,
        seat,
        supportedClub,
        homeClub,
        awayClub,
        buyer,
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Fan Ticket Pass ${ticket.ticketId}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm print:static print:bg-white print:p-0 print:block"
    >
      <div className="w-full max-w-2xl space-y-3 print:max-w-none print:space-y-0">
        {/* Action Bar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/20 bg-slate-900/90 text-white px-4 py-2.5 print:hidden">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Fan Stadium Pass • {ticket.ticketId}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Ticket
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Ticket
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Exporting PNG...' : 'Download Ticket'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ticket pass preview"
              className="rounded-xl p-1.5 text-slate-300 hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Fan Ticket Card */}
        <article
          id="printable-fan-ticket"
          className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 shadow-2xl overflow-hidden print:shadow-none print:border-slate-400 print:rounded-2xl"
        >
          {/* Stadium Header */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-900 text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center -space-x-2 shrink-0">
                {homeClub && (
                  <img
                    src={homeClub.crestAsset}
                    alt={homeClub.shortCode}
                    className="h-12 w-12 rounded-2xl bg-white p-1 object-contain border border-white/30 shadow"
                  />
                )}
                {awayClub && (
                  <img
                    src={awayClub.crestAsset}
                    alt={awayClub.shortCode}
                    className="h-12 w-12 rounded-2xl bg-white p-1 object-contain border border-white/30 shadow"
                  />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                  Official Identity-Bound Stadium Pass • Ghana
                </p>
                <h3 className="text-lg sm:text-xl font-bold truncate">
                  {homeClub && awayClub
                    ? `${homeClub.clubName} vs ${awayClub.clubName}`
                    : supportedClub?.clubName || ticket.matchId}
                </h3>
                <p className="text-xs text-slate-300">
                  {match
                    ? `${match.venue} • ${formatDateTime(match.matchDate)} • ${formatGHS(match.basePriceGHS)}`
                    : ticket.matchId}
                </p>
              </div>
            </div>

            <StatusBadge
              tone={
                ticket.status === 'flagged'
                  ? 'rose'
                  : ticket.status === 'used'
                    ? 'emerald'
                    : 'indigo'
              }
            >
              {ticket.status.toUpperCase()}
            </StatusBadge>
          </div>

          {/* Ticket Body + Scannable QR Code */}
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-8 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-400">
                    Occupant Name
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {ticket.occupantName}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-400">
                    {ticket.occupantType === 'dependent'
                      ? 'Dependent / Minor ID'
                      : 'Ghana Card ID'}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {ticket.occupantGhanaCard}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-400">
                    Occupant Type
                  </span>
                  <span className="font-semibold text-slate-800">
                    {ticket.occupantType === 'dependent'
                      ? 'Dependent Minor (<15)'
                      : 'Verified Adult'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-400">
                    Contact Phone
                  </span>
                  <span className="font-semibold text-slate-800">
                    {ticket.occupantPhone}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-400">
                    Buyer / Guardian
                  </span>
                  <span className="font-semibold text-slate-800">
                    {buyer?.fullName || ticket.occupantName}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-400">
                    Segregated Stand
                  </span>
                  <span className="font-semibold text-slate-800">
                    {seat?.standName || supportedClub?.designatedStand} (
                    {supportedClub?.shortCode})
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-emerald-700">
                    Seat
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {ticket.seatId}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-emerald-700">
                    Ticket ID
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {ticket.ticketId}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-emerald-700">
                    Issued
                  </span>
                  <span className="font-semibold text-slate-800">
                    {formatDateTime(ticket.issuedAt)}
                  </span>
                </div>
              </div>
            </div>

            {/* Real Scannable QR Code Column */}
            <div className="sm:col-span-4 flex flex-col items-center justify-center sm:border-l sm:border-dashed border-slate-200 sm:pl-5 space-y-2">
              <div className="p-2 rounded-2xl border border-slate-200 bg-white shadow-sm">
                <QrCodeSvg
                  value={qrPayload}
                  size={148}
                  title={`QR Code for ${ticket.ticketId}`}
                />
              </div>
              <p className="font-mono text-[11px] font-bold text-slate-800 text-center">
                {ticket.ticketId}
              </p>
              <p className="text-[10px] text-slate-500 text-center leading-tight">
                Encodes ticketId, matchId, seatId, Ghana Card &amp; club stand
              </p>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
};
