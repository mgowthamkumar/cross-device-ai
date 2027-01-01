import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  glass?: boolean;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const padMap = {
  none: '',
  sm: 'p-4 card-pad',
  md: 'p-5 card-pad',
  lg: 'p-6 card-pad',
};

export function Card({
  glass = false,
  interactive = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`rounded-2xl ${glass ? 'surface-glass border border-[var(--border-subtle)]' : 'surface-card'} ${
        interactive
          ? 'transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[#081512]/86'
          : ''
      } ${padMap[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
