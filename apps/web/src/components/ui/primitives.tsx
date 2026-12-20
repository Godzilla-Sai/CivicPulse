import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'navy' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'ai';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, disabled, children, ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary: 'bg-[#2563EB] text-white hover:bg-blue-700 shadow-xs',
      navy: 'bg-[#14263D] text-white hover:bg-[#1e3554] shadow-xs',
      secondary: 'bg-slate-100 text-[#172033] hover:bg-slate-200',
      outline: 'border border-slate-300 bg-white text-[#172033] hover:bg-slate-50',
      ghost: 'text-[#64748B] hover:bg-slate-100 hover:text-[#172033]',
      danger: 'bg-[#DC2626] text-white hover:bg-red-700 shadow-xs',
      ai: 'bg-[#F58220] text-white hover:bg-orange-600 shadow-xs',
    };
    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
      md: 'h-10 px-4 text-sm rounded-lg gap-2',
      lg: 'h-11 px-6 text-sm rounded-xl gap-2',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex items-center justify-center font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1 disabled:opacity-55 disabled:cursor-not-allowed',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#172033] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] disabled:bg-slate-50 disabled:text-slate-500',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[100px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#172033] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] disabled:bg-slate-50',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] disabled:bg-slate-50',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';

export function Badge({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn('civic-card', className)}>{children}</div>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-slate-200/75', className)} />;
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  accentClass = 'bg-blue-50 text-[#2563EB]',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accentClass?: string;
}) {
  return (
    <Card className="p-5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-[#64748B]">{label}</p>
        <p className="text-2xl font-bold text-[#172033] mt-1.5 tabular-nums">{value}</p>
        {sublabel && <p className="text-xs text-[#64748B] mt-1">{sublabel}</p>}
      </div>
      <div className={cn('h-10 w-10 rounded-xl flex items-center justify-center shrink-0', accentClass)}>
        {icon}
      </div>
    </Card>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#172033]">{title}</h3>
      <p className="text-sm text-[#64748B] mt-1 max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LogoMark({ light = false }: { light?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative h-8 w-8 rounded-lg bg-[#14263D] flex items-center justify-center shadow-xs border border-white/10">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3 12h4l2.5-6 4 12 2.5-6H21"
            stroke="#F58220"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="9.5" stroke="#60A5FA" strokeOpacity="0.45" strokeWidth="1.4" />
        </svg>
      </div>
      <span className={cn('text-base font-bold tracking-tight', light ? 'text-white' : 'text-[#14263D]')}>
        Civic<span className={light ? 'text-orange-400' : 'text-[#F58220]'}>Pulse</span>
        <span className={cn('ml-1 text-xs font-semibold px-1.5 py-0.5 rounded', light ? 'bg-white/10 text-blue-200' : 'bg-blue-50 text-[#2563EB]')}>
          AI
        </span>
      </span>
    </div>
  );
}
