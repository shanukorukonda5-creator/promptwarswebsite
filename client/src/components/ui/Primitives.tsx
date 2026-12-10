import type { ReactNode } from 'react';
import { clsx } from 'clsx';

export function Panel({
  title,
  subtitle,
  right,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx('glass-panel rounded-2xl p-5 sm:p-6', className)}>
      {(title || right) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-slate-800/80 pb-3.5">
          <div>
            {title && <h2 className="text-base font-semibold tracking-tight text-slate-100">{title}</h2>}
            {subtitle && <p className="mt-1 text-xs leading-relaxed text-slate-400">{subtitle}</p>}
          </div>
          {right && <div className="flex items-center gap-2">{right}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

const BADGE_STYLES: Record<string, string> = {
  critical: 'bg-red-500/15 text-red-300 border-red-500/40',
  high: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  moderate: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  low: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  delivered: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  en_route: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Executing: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Analyzing: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Processing: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Collaborating: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  rerouted: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  pending_approval: 'bg-orange-500/15 text-orange-200 border-orange-400/50',
  'Waiting for Approval': 'bg-orange-500/15 text-orange-200 border-orange-400/50',
  available: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  assigned: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  maintenance: 'bg-slate-600/30 text-slate-300 border-slate-500/40',
  cancelled: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
  failed: 'bg-red-500/15 text-red-300 border-red-500/40',
  blocked: 'bg-red-500/15 text-red-300 border-red-500/40',
  flooded: 'bg-red-500/15 text-red-300 border-red-500/40',
  congested: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  open: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  restricted: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Idle: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
};

const HUMAN_STATUS_LABELS: Record<string, string> = {
  pending_approval: 'Needs Approval',
  en_route: 'On the Way',
  rerouted: 'Safely Rerouted',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  failed: 'Failed',
  available: 'Ready',
  assigned: 'Assigned',
  maintenance: 'In Repair',
  'Waiting for Approval': 'Waiting for Approval',
};

export function StatusBadge({ value, className }: { value: string; className?: string }) {
  const style = BADGE_STYLES[value] || 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  const label = HUMAN_STATUS_LABELS[value] || value.replace(/_/g, ' ');
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize tracking-normal',
        style,
        className
      )}
    >
      {label}
    </span>
  );
}

export function ProvenanceTag({ label }: { label: string }) {
  const isLive = label.includes('Live');
  const isHuman = label.includes('Human');
  const isAi = label.includes('AI');
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        isLive
          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
          : isHuman
            ? 'border-sky-500/35 bg-sky-500/10 text-sky-300'
            : isAi
              ? 'border-violet-500/35 bg-violet-500/10 text-violet-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  accent = 'cyan',
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: 'cyan' | 'red' | 'orange' | 'emerald' | 'amber';
  icon?: ReactNode;
}) {
  const ring = {
    cyan: 'border-slate-700/70 text-sky-300',
    red: 'border-red-500/30 text-red-400',
    orange: 'border-orange-500/30 text-orange-400',
    emerald: 'border-emerald-500/30 text-emerald-400',
    amber: 'border-amber-500/30 text-amber-300',
  }[accent];

  return (
    <div className={clsx('glass-panel rounded-2xl border p-4 sm:p-5 transition hover:border-sky-400/40', ring.split(' ')[0])}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        {icon && <div className={clsx('rounded-xl bg-slate-800/80 p-2', ring.split(' ')[1])}>{icon}</div>}
      </div>
      <div className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
    </div>
  );
}
