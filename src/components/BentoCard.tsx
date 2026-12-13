import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface BentoCardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const BentoCard: React.FC<BentoCardProps> = ({
  children,
  className = '',
  title,
  subtitle,
  action,
}) => {
  return (
    <section
      className={`rounded-3xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-bento dark:shadow-bento-dark transition-colors ${className}`}
    >
      {(title || subtitle || action) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
};

interface KpiBentoCardProps {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  accent?: 'emerald' | 'amber' | 'rose' | 'indigo';
  trend?: string;
  onClick?: () => void;
}

const ACCENT_CLASSES: Record<NonNullable<KpiBentoCardProps['accent']>, string> = {
  emerald:
    'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
  amber:
    'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  rose:
    'bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
  indigo:
    'bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60',
};

export const KpiBentoCard: React.FC<KpiBentoCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'emerald',
  trend,
  onClick,
}) => {
  const baseClass =
    'rounded-3xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/90 p-5 shadow-bento dark:shadow-bento-dark flex flex-col justify-between gap-4 text-left w-full';
  const interactiveClass = onClick
    ? ' cursor-pointer transition hover:border-emerald-400/70 dark:hover:border-emerald-600/70 hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/40'
    : '';

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {value}
          </p>
        </div>
        <div
          className={`h-11 w-11 rounded-2xl border flex items-center justify-center shrink-0 ${ACCENT_CLASSES[accent]}`}
        >
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-500 dark:text-slate-400">{hint}</span>
        {trend && (
          <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
            {trend}
          </span>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${baseClass}${interactiveClass}`}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
};

interface StatusBadgeProps {
  tone: 'emerald' | 'amber' | 'rose' | 'slate' | 'indigo';
  children: React.ReactNode;
  onClick?: () => void;
  title?: string;
}

const BADGE_TONES: Record<StatusBadgeProps['tone'], string> = {
  emerald:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
  rose:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
  slate:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  indigo:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone,
  children,
  onClick,
  title,
}) => {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition hover:brightness-95 dark:hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer ${BADGE_TONES[tone]}`}
      >
        {children}
      </button>
    );
  }
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${BADGE_TONES[tone]}`}
    >
      {children}
    </span>
  );
};
