import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { SupporterIdentityMatch, SupporterUser, TicketRecord } from '../types/ticketing';
import { normalizeGhanaCardId, normalizeGhanaPhone } from '../utils/identitySync';

export interface BuyerGuardianSelection {
  buyerUid?: string;
  buyerName: string;
  buyerGhanaCard?: string;
  buyerPhone?: string;
}

interface BuyerGuardianComboboxProps {
  users: SupporterUser[];
  tickets: TicketRecord[];
  value: BuyerGuardianSelection;
  onChange: (next: BuyerGuardianSelection) => void;
  autoSyncSuggestion?: SupporterIdentityMatch | null;
  onAcceptAutoSync?: (match: SupporterIdentityMatch) => void;
  onDismissAutoSync?: () => void;
  placeholder?: string;
}

export const BuyerGuardianCombobox: React.FC<BuyerGuardianComboboxProps> = ({
  users,
  tickets,
  value,
  onChange,
  autoSyncSuggestion,
  onAcceptAutoSync,
  onDismissAutoSync,
  placeholder = 'Type name, GHA-... or phone...',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Build deduplicated directory from registered supporters + historical ticket occupants
  const directoryOptions = useMemo(() => {
    const seenKeys = new Set<string>();
    const options: Array<{
      key: string;
      uid?: string;
      fullName: string;
      ghanaCardId: string;
      phone: string;
      badge: string;
      isRegistered: boolean;
    }> = [];

    for (const u of users) {
      seenKeys.add(u.uid);
      options.push({
        key: u.uid,
        uid: u.uid,
        fullName: u.fullName,
        ghanaCardId: u.ghanaCardId,
        phone: u.phone,
        badge: `${u.loyaltyTier} • ${u.role}`,
        isRegistered: true,
      });
    }

    for (const t of tickets) {
      if (t.occupantType === 'dependent') continue;
      const normalizedCard = normalizeGhanaCardId(t.occupantGhanaCard);
      const alreadyExists = options.some(
        (o) =>
          o.uid === t.buyerUid &&
          normalizeGhanaCardId(o.ghanaCardId) === normalizedCard
      );
      if (!alreadyExists && !seenKeys.has(normalizedCard)) {
        seenKeys.add(normalizedCard);
        options.push({
          key: `tkt-${t.ticketId}`,
          uid: t.buyerUid,
          fullName: t.occupantName,
          ghanaCardId: t.occupantGhanaCard,
          phone: t.occupantPhone,
          badge: `Past Ticket (${t.ticketId})`,
          isRegistered: false,
        });
      }
    }

    return options;
  }, [users, tickets]);

  const filteredOptions = useMemo(() => {
    const raw = value.buyerName.trim();
    if (!raw) return directoryOptions;
    const q = raw.toLowerCase();
    const cardQ = normalizeGhanaCardId(raw);
    const phoneQ = normalizeGhanaPhone(raw);

    return directoryOptions.filter((opt) => {
      if (opt.fullName.toLowerCase().includes(q)) return true;
      if (cardQ && normalizeGhanaCardId(opt.ghanaCardId).includes(cardQ)) return true;
      if (phoneQ.length >= 4 && normalizeGhanaPhone(opt.phone).includes(phoneQ)) return true;
      return false;
    });
  }, [directoryOptions, value.buyerName]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [filteredOptions.length, isOpen]);

  const trimmedInput = value.buyerName.trim();
  const exactNameMatch = directoryOptions.some(
    (o) => o.fullName.toLowerCase() === trimmedInput.toLowerCase()
  );

  const handleSelectOption = (opt: (typeof directoryOptions)[number]) => {
    onChange({
      buyerUid: opt.uid,
      buyerName: opt.fullName,
      buyerGhanaCard: opt.ghanaCardId,
      buyerPhone: opt.phone,
    });
    setIsOpen(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const typed = e.target.value;
    // Check if the admin directly typed an exact Ghana Card or full phone inside the combobox
    const cardNorm = normalizeGhanaCardId(typed);
    const phoneNorm = normalizeGhanaPhone(typed);
    const matchedByIdOrPhone = directoryOptions.find(
      (o) =>
        (cardNorm.length >= 10 && normalizeGhanaCardId(o.ghanaCardId) === cardNorm) ||
        (phoneNorm.length >= 9 && normalizeGhanaPhone(o.phone) === phoneNorm)
    );

    if (matchedByIdOrPhone) {
      onChange({
        buyerUid: matchedByIdOrPhone.uid,
        buyerName: matchedByIdOrPhone.fullName,
        buyerGhanaCard: matchedByIdOrPhone.ghanaCardId,
        buyerPhone: matchedByIdOrPhone.phone,
      });
      setIsOpen(false);
      return;
    }

    // Otherwise keep custom typed name seamlessly
    const exactMatch = directoryOptions.find(
      (o) => o.fullName.toLowerCase() === typed.trim().toLowerCase()
    );
    onChange({
      buyerUid: exactMatch?.uid,
      buyerName: typed,
      buyerGhanaCard: exactMatch?.ghanaCardId ?? value.buyerGhanaCard,
      buyerPhone: exactMatch?.phone ?? value.buyerPhone,
    });
    if (!isOpen) setIsOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0
      );
    } else if (e.key === 'Enter' && filteredOptions[highlightedIndex]) {
      e.preventDefault();
      handleSelectOption(filteredOptions[highlightedIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const isSyncedToSuggestion =
    autoSyncSuggestion &&
    value.buyerName.trim().toLowerCase() ===
      autoSyncSuggestion.fullName.trim().toLowerCase();

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label="Buyer or Guardian"
          required
          value={value.buyerName}
          onFocus={() => setIsOpen(true)}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-3 pr-14 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value.buyerName && (
            <button
              type="button"
              onClick={() => {
                onChange({ buyerName: '', buyerUid: undefined });
                setIsOpen(true);
              }}
              aria-label="Clear Buyer or Guardian"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label="Toggle Buyer or Guardian suggestions"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Status / Auto-Sync Pill */}
      {autoSyncSuggestion ? (
        isSyncedToSuggestion ? (
          <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
            <UserCheck className="w-3 h-3 shrink-0" />
            Auto-synced from {autoSyncSuggestion.matchedBy === 'ghanaCardId' ? autoSyncSuggestion.ghanaCardId : autoSyncSuggestion.phone}
          </p>
        ) : (
          <div className="mt-1.5 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/90 dark:bg-amber-950/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-amber-900 dark:text-amber-200 truncate">
              <Sparkles className="w-3 h-3 inline mr-1 text-amber-600 dark:text-amber-400" />
              Matched: <strong>{autoSyncSuggestion.fullName}</strong>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onAcceptAutoSync?.(autoSyncSuggestion)}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 text-[10px] font-bold transition"
              >
                Use Match
              </button>
              {onDismissAutoSync && (
                <button
                  type="button"
                  onClick={onDismissAutoSync}
                  className="rounded-lg border border-amber-300 dark:border-amber-700 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200"
                >
                  Keep
                </button>
              )}
            </div>
          </div>
        )
      ) : trimmedInput && !value.buyerUid ? (
        <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
          <UserPlus className="w-3 h-3 shrink-0" />
          New custom supporter record will be created
        </p>
      ) : null}

      {/* Combobox Dropdown */}
      {isOpen && (
        <div
          role="listbox"
          className="absolute z-30 mt-1.5 w-full min-w-[260px] max-h-60 overflow-y-auto rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-xl p-1.5 space-y-1"
        >
          {trimmedInput && !exactNameMatch && (
            <button
              type="button"
              onClick={() => {
                onChange({
                  buyerUid: undefined,
                  buyerName: trimmedInput,
                  buyerGhanaCard: value.buyerGhanaCard,
                  buyerPhone: value.buyerPhone,
                });
                setIsOpen(false);
              }}
              className="w-full text-left rounded-xl px-2.5 py-2 text-xs bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-900 dark:text-indigo-200 flex items-center justify-between gap-2 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/60 transition"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                Use custom name: &ldquo;{trimmedInput}&rdquo;
              </span>
              <span className="text-[10px] font-bold uppercase shrink-0">New</span>
            </button>
          )}

          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              No directory match. Keep typing to issue under a custom Buyer / Guardian name.
            </div>
          ) : (
            filteredOptions.map((opt, idx) => {
              const isSelected = value.buyerUid
                ? value.buyerUid === opt.uid
                : value.buyerName.trim().toLowerCase() === opt.fullName.toLowerCase();
              const isHighlighted = idx === highlightedIndex;

              return (
                <button
                  key={opt.key}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => handleSelectOption(opt)}
                  className={`w-full text-left rounded-xl px-2.5 py-2 transition flex items-start justify-between gap-2 ${
                    isHighlighted
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{opt.fullName}</p>
                    <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {opt.ghanaCardId} • {opt.phone}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {opt.badge}
                    </span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
