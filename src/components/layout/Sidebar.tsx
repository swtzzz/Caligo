import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Send,
  Building2,
  ShieldAlert,
  GitCommit,
  LifeBuoy,
  FileText,
  ExternalLink,
} from 'lucide-react';

interface NavItem {
  name: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  isPlaceholder?: boolean;
}

const navItems: NavItem[] = [
  { name: 'Dashboard', to: '/', icon: LayoutDashboard },
  { name: 'New Instruction', to: '/instructions/new', icon: Send },
  { name: 'Suppliers', to: '/suppliers', icon: Building2 },
  { name: 'Holds Queue', to: '/holds', icon: ShieldAlert },
  { name: 'Payment Journey', to: '/journey', icon: GitCommit },
  { name: 'Recovery (Teammate)', to: '/recovery', icon: LifeBuoy, badge: 'Partner' },
  { name: 'Audit Trail', to: '/audit', icon: FileText },
];

export const Sidebar: React.FC = () => {
  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 min-h-[calc(100vh-4rem)]">
      {/* Navigation links */}
      <nav className="p-4 space-y-1.5 flex-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-3 py-2">
          Integrity Gatekeeper
        </div>

        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-brand-600 text-white shadow-xs font-semibold'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`
            }
          >
            <div className="flex items-center gap-3">
              <item.icon className="w-4 h-4 shrink-0" />
              <span>{item.name}</span>
            </div>
            {item.badge && (
              <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                {item.badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Module separation callout */}
      <div className="p-4 border-t border-slate-800/80 text-[11px] text-slate-400 bg-slate-950/40">
        <div className="font-semibold text-slate-200 mb-1 flex items-center justify-between">
          <span>Module Ownership</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        </div>
        <div className="text-slate-400 leading-relaxed">
          <span className="text-emerald-400 font-medium">My Module:</span> Instruction Integrity (Port 8000)<br />
          <span className="text-sky-400 font-medium">Teammate:</span> Payment Recovery & PayPal Adapter
        </div>
      </div>
    </aside>
  );
};

