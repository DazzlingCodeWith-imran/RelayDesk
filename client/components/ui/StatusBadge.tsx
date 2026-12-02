import React from 'react';
import { Activity, CheckCircle2, Clock, WifiOff, XCircle } from 'lucide-react';
import { cn } from '../../utilities/format.ts';

export type StatusKind =
  | 'waiting'
  | 'active'
  | 'ended'
  | 'expired'
  | 'connected'
  | 'disconnected';

interface StatusBadgeProps {
  status: StatusKind;
  className?: string;
}

const configMap: Record<
  StatusKind,
  { label: string; classes: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  waiting: {
    label: 'Waiting',
    classes: 'border-amber-200 bg-amber-50/80 text-amber-800',
    Icon: Clock,
  },
  active: {
    label: 'Live Session',
    classes: 'border-emerald-200 bg-emerald-50/80 text-emerald-800',
    Icon: Activity,
  },
  connected: {
    label: 'Connected',
    classes: 'border-emerald-200 bg-emerald-50/80 text-emerald-800',
    Icon: CheckCircle2,
  },
  ended: {
    label: 'Completed',
    classes: 'border-slate-200 bg-slate-100 text-slate-700',
    Icon: CheckCircle2,
  },
  expired: {
    label: 'Expired',
    classes: 'border-rose-200 bg-rose-50/80 text-rose-700',
    Icon: XCircle,
  },
  disconnected: {
    label: 'Disconnected',
    classes: 'border-slate-200 bg-slate-100 text-slate-600',
    Icon: WifiOff,
  },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const cfg = configMap[status] || configMap.waiting;
  const Icon = cfg.Icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0',
        cfg.classes,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
