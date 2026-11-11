import React from 'react';
import { CheckCircle2, ShieldAlert, AlertTriangle, Clock, Ban, Sparkles } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md', showIcon = true }) => {
  const norm = (status || '').toUpperCase().trim();

  let colorClasses = 'bg-slate-100 text-slate-700 border-slate-200';
  let IconComponent = Clock;

  switch (norm) {
    case 'ALLOW':
    case 'APPROVED':
    case 'RECOVERED':
      colorClasses = 'bg-emerald-50 text-emerald-700 border-emerald-200';
      IconComponent = CheckCircle2;
      break;

    case 'HOLD':
    case 'BLOCKED':
    case 'REJECTED':
      colorClasses = 'bg-rose-50 text-rose-700 border-rose-200';
      IconComponent = ShieldAlert;
      break;

    case 'OPEN':
    case 'PENDING_CHECK':
    case 'PENDING':
    case 'RECOVERING':
      colorClasses = 'bg-amber-50 text-amber-700 border-amber-200';
      IconComponent = AlertTriangle;
      break;

    case 'AI_ASSIST':
    case 'AI':
      colorClasses = 'bg-purple-50 text-purple-700 border-purple-200';
      IconComponent = Sparkles;
      break;

    case 'FALLBACK':
      colorClasses = 'bg-sky-50 text-sky-700 border-sky-200';
      IconComponent = Clock;
      break;

    default:
      colorClasses = 'bg-slate-100 text-slate-700 border-slate-200';
      IconComponent = Clock;
      break;
  }

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1 font-medium',
    md: 'text-xs px-2.5 py-1 gap-1.5 font-semibold',
    lg: 'text-sm px-3.5 py-1.5 gap-2 font-bold tracking-wide',
  }[size];

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
  }[size];

  return (
    <span className={`inline-flex items-center rounded-full border shadow-sm ${colorClasses} ${sizeClasses}`}>
      {showIcon && <IconComponent className={iconSizes} />}
      <span>{norm}</span>
    </span>
  );
};

