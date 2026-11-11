import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingSpinnerProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  fullHeight?: boolean;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  label = 'Loading...',
  size = 'md',
  fullHeight = false,
}) => {
  const sizeClass = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-10 h-10',
  }[size];

  return (
    <div className={`flex flex-col items-center justify-center gap-3 text-slate-500 ${fullHeight ? 'min-h-[300px]' : 'py-8'}`}>
      <Loader2 className={`${sizeClass} animate-spin text-brand-500`} />
      {label && <span className="text-xs font-medium text-slate-500">{label}</span>}
    </div>
  );
};

