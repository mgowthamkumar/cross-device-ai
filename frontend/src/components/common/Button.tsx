import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'btn-accent-gradient shadow-sm font-medium',
  secondary:
    'bg-[#0a1815]/90 text-slate-100 border border-[var(--border-default)] hover:bg-[#122621] hover:border-[var(--border-strong)] font-medium',
  ghost:
    'bg-transparent text-slate-200 border border-transparent hover:bg-slate-800/70 hover:text-white',
  danger:
    'bg-rose-500/15 text-rose-200 border border-rose-400/40 hover:bg-rose-500/25 font-medium',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-10 px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'min-h-11 px-5 py-2.5 text-sm rounded-xl gap-2',
  icon: 'min-h-10 min-w-10 p-2 rounded-xl justify-center',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
