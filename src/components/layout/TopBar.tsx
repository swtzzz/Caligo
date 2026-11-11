import React, { useState } from 'react';
import { DEMO_USERS } from '../../types';
import { useUser } from '../../context/UserContext';
import { Shield, User, ChevronDown, Check, Sparkles, RotateCcw } from 'lucide-react';
import { integrityApi } from '../../api/integrity';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../context/ToastContext';

export const TopBar: React.FC = () => {
  const { currentUser, switchUser } = useUser();
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();
  const [isResetting, setIsResetting] = useState(false);

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      await integrityApi.resetDemoData();
      await queryClient.invalidateQueries();
      showSuccess('Demo database reset to clean initial state!');
    } catch (err: any) {
      showError(err.message || 'Failed to reset demo data');
    } finally {
      setIsResetting(false);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'verifier':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'requester':
      default:
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200/80 px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      {/* Left: Branding & Hackathon Banner */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-brand-600 to-brand-500 flex items-center justify-center text-white font-black text-lg shadow-sm">
            P
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span>PayPal Integrity & Recovery</span>
              <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-brand-50 text-brand-600 border border-brand-100">
                Hackathon Demo
              </span>
            </div>
            <div className="text-[11px] text-slate-500 hidden sm:block">
              BEC Defense Gatekeeper & Autonomous Payment Assurance
            </div>
          </div>
        </div>
      </div>

      {/* Right: Demo User Switcher & Role Badge */}
      <div className="flex items-center gap-4">
        {/* Advisory AI pill */}
        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs">
          <Sparkles className="w-3.5 h-3.5 text-purple-500" />
          <span className="font-medium">Advisory AI: Active</span>
        </div>

        {/* Demo User Switcher */}
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-1.5 pl-3">
          <div className="flex items-center gap-2 text-xs">
            <User className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-medium text-slate-700 hidden sm:inline">Active User:</span>
          </div>

          <div className="relative">
            <select
              value={currentUser.id}
              onChange={(e) => switchUser(e.target.value)}
              className="appearance-none bg-white border border-slate-200 rounded-md py-1 pl-2.5 pr-8 text-xs font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-brand-500 cursor-pointer shadow-xs"
              aria-label="Switch demo persona"
            >
              {DEMO_USERS.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} ({user.role})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Current Role Badge */}
          <span
            className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${getRoleBadgeColor(
              currentUser.role
            )}`}
          >
            {currentUser.role}
          </span>
        </div>

        {/* Quick Reset Demo Button */}
        <button
          onClick={handleResetDemo}
          disabled={isResetting}
          className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 border border-slate-200 transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          title="Reset Demo Data (wipes and resets to fresh state)"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin text-brand-600' : 'text-slate-500'}`} />
          <span className="hidden xl:inline">{isResetting ? 'Resetting...' : 'Reset Demo'}</span>
        </button>
      </div>
    </header>
  );
};

