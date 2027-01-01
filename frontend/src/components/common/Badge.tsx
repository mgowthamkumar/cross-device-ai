import React from 'react';

export type BadgeVariant = 'neutral' | 'blue' | 'purple' | 'success' | 'warning' | 'danger';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-800/80 text-slate-200 border-slate-600/50',
  blue: 'bg-blue-500/12 text-blue-300 border-blue-400/35',
  purple: 'bg-purple-500/12 text-purple-300 border-purple-400/35',
  success: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/35',
  warning: 'bg-amber-500/12 text-amber-300 border-amber-400/35',
  danger: 'bg-rose-500/12 text-rose-300 border-rose-400/35',
};

export function Badge({ children, variant = 'neutral', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
