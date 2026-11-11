import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ShieldAlert, Filter, Clock, ChevronRight, AlertTriangle } from 'lucide-react';
import { integrityApi } from '../api/integrity';
import { HoldStatus } from '../types';
import { Card } from '../components/common/Card';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';

export const HoldsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const currentStatusFilter = (searchParams.get('status') as HoldStatus) || undefined;

  const { data: holds = [], isLoading } = useQuery({
    queryKey: ['holds', currentStatusFilter],
    queryFn: () => integrityApi.getHolds(currentStatusFilter),
  });

  const handleStatusChange = (statusVal?: string) => {
    if (statusVal) {
      setSearchParams({ status: statusVal });
    } else {
      setSearchParams({});
    }
  };

  const getRelativeTime = (isoString: string) => {
    try {
      const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
      if (diffSec < 60) return `${diffSec}s ago`;
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
      return `${Math.floor(diffSec / 86400)}d ago`;
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Compliance Holds Queue</h1>
          <p className="text-xs text-slate-500 mt-1">
            Payment instructions intercepted by the deterministic rules engine awaiting independent compliance review.
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
          <button
            onClick={() => handleStatusChange(undefined)}
            className={`px-3 py-1.5 rounded-md transition ${
              !currentStatusFilter ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Holds
          </button>
          <button
            onClick={() => handleStatusChange('OPEN')}
            className={`px-3 py-1.5 rounded-md transition ${
              currentStatusFilter === 'OPEN'
                ? 'bg-amber-500 text-white shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Open Holds
          </button>
          <button
            onClick={() => handleStatusChange('APPROVED')}
            className={`px-3 py-1.5 rounded-md transition ${
              currentStatusFilter === 'APPROVED'
                ? 'bg-emerald-600 text-white shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Approved
          </button>
          <button
            onClick={() => handleStatusChange('REJECTED')}
            className={`px-3 py-1.5 rounded-md transition ${
              currentStatusFilter === 'REJECTED'
                ? 'bg-rose-600 text-white shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rejected
          </button>
        </div>
      </div>

      {/* Holds Table */}
      <Card bodyClassName="p-0">
        {isLoading ? (
          <LoadingSpinner label="Loading holds queue..." />
        ) : holds.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title="No holds found"
            description={
              currentStatusFilter
                ? `No holds found with status "${currentStatusFilter}".`
                : 'There are currently no compliance holds in the system.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Hold ID</th>
                  <th className="py-3 px-4">Instruction Ref</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Risk Flags</th>
                  <th className="py-3 px-4">Trigger Reason</th>
                  <th className="py-3 px-4">Created By</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {holds.map((hold) => (
                  <tr
                    key={hold.id}
                    onClick={() => navigate(`/holds/${hold.id}`)}
                    className="hover:bg-slate-50/80 transition cursor-pointer group"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      #{hold.id}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      Instruction #{hold.instruction_id}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={hold.status} size="sm" />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {hold.risk_flags.map((flag) => (
                          <span
                            key={flag}
                            className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold uppercase"
                          >
                            {flag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-xs truncate text-slate-600" title={hold.reason}>
                      {hold.reason}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      <span className="font-medium text-slate-700">{hold.created_by}</span>
                      {hold.resolved_by && (
                        <div className="text-[10px] text-slate-400">
                          Resolved by: {hold.resolved_by}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-brand-600 group-hover:text-brand-800 font-semibold inline-flex items-center gap-1">
                        <span>Investigate</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

