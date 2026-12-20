import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ComplaintStatus, SeverityLevel } from '@civicpulse/shared';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function severityBadgeClass(level: SeverityLevel): string {
  switch (level) {
    case 'Critical':
      return 'bg-red-900/10 text-red-900 border-red-900/25';
    case 'High':
      return 'bg-orange-500/12 text-orange-700 border-orange-500/30';
    case 'Medium':
      return 'bg-amber-500/12 text-amber-800 border-amber-500/30';
    case 'Low':
      return 'bg-emerald-500/12 text-emerald-700 border-emerald-500/30';
  }
}

export function statusBadgeClass(status: ComplaintStatus): string {
  switch (status) {
    case 'RESOLVED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'IN_PROGRESS':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'ACKNOWLEDGED':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'ASSIGNED':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'AI_ANALYZED':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'NEEDS_INFO':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'REJECTED':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'SUBMITTED':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function severityHex(level: SeverityLevel): string {
  switch (level) {
    case 'Critical':
      return '#991b1b';
    case 'High':
      return '#ea580c';
    case 'Medium':
      return '#d97706';
    case 'Low':
      return '#16a34a';
  }
}
