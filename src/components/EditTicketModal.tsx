import React, { useMemo, useState } from 'react';
import { Save, Ticket, X } from 'lucide-react';
import type {
  ClubRecord,
  MatchRecord,
  OccupantType,
  SeatRecord,
  SupporterUser,
  TicketRecord,
  UpdateIssuedTicketInput,
} from '../types/ticketing';

interface EditTicketModalProps {
  ticket: TicketRecord;
  buyer?: SupporterUser;
  match?: MatchRecord;
  seats: SeatRecord[];
  clubs: ClubRecord[];
  onClose: () => void;
  onSave: (input: UpdateIssuedTicketInput) => Promise<void>;
}

export const EditTicketModal: React.FC<EditTicketModalProps> = ({
  ticket,
  buyer,
  match,
  seats,
  clubs,
  onClose,
  onSave,
}) => {
  const initialCard =
    ticket.occupantType === 'dependent'
      ? ticket.guardianGhanaCard ||
        ticket.occupantGhanaCard.replace(/^DEP-UNDER15-/i, '')
      : ticket.occupantGhanaCard;

  const [buyerName, setBuyerName] = useState(buyer?.fullName || ticket.occupantName);
  const [occupantName, setOccupantName] = useState(ticket.occupantName);
  const [occupantType, setOccupantType] = useState<OccupantType>(ticket.occupantType);
  const [ghanaCardId, setGhanaCardId] = useState(initialCard);
  const [occupantPhone, setOccupantPhone] = useState(ticket.occupantPhone);
  const [seatId, setSeatId] = useState(ticket.seatId);
  const [saving, setSaving] = useState(false);

  const selectableSeats = useMemo(() => {
    return seats.filter(
      (s) =>
        s.matchId === ticket.matchId &&
        (s.seatId === ticket.seatId || s.status === 'available')
    );
  }, [seats, ticket.matchId, ticket.seatId]);

  const homeClub = clubs.find((c) => c.clubId === match?.homeClubId);
  const awayClub = clubs.find((c) => c.clubId === match?.awayClubId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ticketId: ticket.ticketId,
        buyerName,
        occupantName,
        occupantGhanaCard: ghanaCardId,
        occupantPhone,
        occupantType,
        seatId,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-ticket-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm print:hidden"
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Ticket className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="edit-ticket-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                Edit Issued Ticket ({ticket.ticketId})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {homeClub && awayClub
                  ? `${homeClub.shortCode} vs ${awayClub.shortCode} • ${match?.venue}`
                  : ticket.matchId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit ticket modal"
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Buyer / Guardian Name
              </label>
              <input
                type="text"
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Occupant Name
              </label>
              <input
                type="text"
                required
                value={occupantName}
                onChange={(e) => setOccupantName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Occupant Type
              </label>
              <select
                value={occupantType}
                onChange={(e) => setOccupantType(e.target.value as OccupantType)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="adult">Adult (Ghana Card)</option>
                <option value="dependent">Dependent Minor (&lt;15)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {occupantType === 'dependent' ? 'Guardian Ghana Card ID' : 'Ghana Card ID'}
              </label>
              <input
                type="text"
                required
                value={ghanaCardId}
                onChange={(e) => setGhanaCardId(e.target.value)}
                placeholder="GHA-123456789-0"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
              {occupantType === 'dependent' && (
                <p className="mt-1 text-[10px] font-mono text-slate-500">
                  Saved as DEP-UNDER15-{ghanaCardId.trim().toUpperCase()}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Contact Phone Number
              </label>
              <input
                type="text"
                required
                value={occupantPhone}
                onChange={(e) => setOccupantPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Assigned Seat (Same Match)
              </label>
              <select
                value={seatId}
                onChange={(e) => setSeatId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {selectableSeats.map((s) => {
                  const club = clubs.find((c) => c.clubId === s.assignedClubId);
                  return (
                    <option key={s.seatId} value={s.seatId}>
                      {s.seatId} — {s.standName} ({club?.shortCode})
                      {s.seatId === ticket.seatId ? ' [Current]' : ' [Available]'}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Ticket Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
