import type { ReactNode } from 'react';
import { Info } from 'lucide-react';

interface InfoBannerProps {
  tone?: 'blue' | 'purple' | 'emerald';
  children: ReactNode;
}

const toneStyles = {
  blue: 'border-blue-400/25 bg-blue-500/8 text-blue-100',
  purple: 'border-purple-400/25 bg-purple-500/8 text-purple-100',
  emerald: 'border-emerald-300/25 bg-emerald-500/8 text-emerald-100',
};

const iconStyles = {
  blue: 'text-blue-300',
  purple: 'text-purple-300',
  emerald: 'text-emerald-300',
};

export function InfoBanner({ tone = 'blue', children }: InfoBannerProps) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed ${toneStyles[tone]}`}
    >
      <Info className={`mt-0.5 size-4 shrink-0 ${iconStyles[tone]}`} aria-hidden="true" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}
