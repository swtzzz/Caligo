import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  FileText,
  Search,
  Filter,
  RefreshCw,
  ExternalLink,
  X,
  Copy,
  Check,
  Calendar,
  User,
  Shield,
  Code,
} from 'lucide-react';
import { integrityApi } from '../api/integrity';
import { AuditEventItem } from '../types';
import { Card } from '../components/common/Card';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../context/ToastContext';

export const AuditLogPage: React.FC = () => {
  const { showSuccess } = useToast();
  const [paymentIdFilter, setPaymentIdFilter] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('ALL');
  const [actorFilter, setActorFilter] = useState<string>('ALL');
  const [selectedEvent, setSelectedEvent] = useState<AuditEventItem | null>(null);
  const [copied, setCopied] = useState(false);

  // Fetch all audit logs or for filtered payment ID
  const {
    data: auditEvents = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['auditLogs', paymentIdFilter],
    queryFn: () => integrityApi.getAuditLogs(paymentIdFilter.trim() ? paymentIdFilter.trim() : undefined),
  });

  // Extract unique event types & actors for filters
  const uniqueEventTypes = useMemo(() => {
    const set = new Set<string>();
    auditEvents.forEach((e) => set.add(e.event_type));
    return Array.from(set).sort();
  }, [auditEvents]);

  const uniqueActors = useMemo(() => {
    const set = new Set<string>();
    auditEvents.forEach((e) => set.add(e.actor));
    return Array.from(set).sort();
  }, [auditEvents]);

  // Filtered in-memory list
  const filteredEvents = useMemo(() => {
    return auditEvents.filter((item) => {
      if (eventTypeFilter !== 'ALL' && item.event_type !== eventTypeFilter) {
        return false;
      }
      if (actorFilter !== 'ALL' && item.actor !== actorFilter) {
        return false;
      }
      return true;
    });
  }, [auditEvents, eventTypeFilter, actorFilter]);

  const handleCopyDetails = (details: Record<string, any>) => {
    navigator.clipboard.writeText(JSON.stringify(details, null, 2));
    setCopied(true);
    showSuccess('Audit details copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const getEventBadgeClass = (eventType: string) => {
    switch (eventType) {
      case 'HOLD_APPROVED':
      case 'DESTINATION_UPDATED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'HOLD_PLACED':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'HOLD_REJECTED':
      case 'TAMPER_DETECTED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'VERIFICATION_REQUESTED':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'AI_EXTRACTION_PERFORMED':
      case 'AI_EXPLANATION_GENERATED':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      default:
        return 'bg-blue-50 text-blue-700 border-blue-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Audit Trail & Compliance Log</h1>
          <p className="text-sm text-slate-500 mt-1">
            Immutable, append-only security logs recording every evaluation, hold, verification, and tamper check.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isRefetching}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 text-slate-500 ${isRefetching ? 'animate-spin' : ''}`} />
          Refresh Log
        </button>
      </div>

      {/* Filter Controls Card */}
      <Card className="p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Payment ID Search */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Filter by Payment ID</label>
            <div className="relative">
              <input
                type="text"
                value={paymentIdFilter}
                onChange={(e) => setPaymentIdFilter(e.target.value)}
                placeholder="e.g. PAY-DEMO-SCENARIO-1"
                className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-mono"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>
          </div>

          {/* Event Type Filter */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Filter by Event Type</label>
            <select
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            >
              <option value="ALL">All Event Types ({auditEvents.length})</option>
              {uniqueEventTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Actor Filter */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Filter by Actor</label>
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            >
              <option value="ALL">All Actors</option>
              {uniqueActors.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Audit Events Table */}
      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center">
          <LoadingSpinner size="lg" label="Loading audit events..." />
        </div>
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          title="No Audit Events Found"
          description={
            paymentIdFilter || eventTypeFilter !== 'ALL' || actorFilter !== 'ALL'
              ? 'No records match the current filters. Try resetting the filters.'
              : 'No audit records have been created yet. Evaluate a payment instruction to generate events.'
          }
          action={
            (paymentIdFilter || eventTypeFilter !== 'ALL' || actorFilter !== 'ALL') ? (
              <button
                type="button"
                onClick={() => {
                  setPaymentIdFilter('');
                  setEventTypeFilter('ALL');
                  setActorFilter('ALL');
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
              >
                Reset Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Event ID</th>
                  <th className="py-3 px-4">Payment ID</th>
                  <th className="py-3 px-4">Event Type</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredEvents.map((event) => (
                  <tr key={event.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500">#{event.id}</td>
                    <td className="py-3.5 px-4">
                      <Link
                        to={`/journey?payment_id=${encodeURIComponent(event.payment_id)}`}
                        className="font-mono text-xs font-medium text-brand-600 hover:text-brand-700 hover:underline inline-flex items-center gap-1"
                      >
                        {event.payment_id}
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-md border ${getEventBadgeClass(event.event_type)}`}>
                        {event.event_type}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono text-xs bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                        {event.actor}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(event.created_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setSelectedEvent(event)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                      >
                        <Code className="w-3.5 h-3.5 text-slate-500" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex justify-between items-center">
            <span>Showing {filteredEvents.length} of {auditEvents.length} events</span>
            <span className="text-slate-400">Append-Only Cryptographic Audit Log</span>
          </div>
        </Card>
      )}

      {/* Details Modal / Drawer */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-brand-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Audit Event #{selectedEvent.id}: {selectedEvent.event_type}
                </h3>
              </div>
              <button
                onClick={() => setSelectedEvent(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 block mb-0.5">Payment ID:</span>
                  <span className="font-mono font-semibold text-slate-800">{selectedEvent.payment_id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Actor:</span>
                  <span className="font-mono font-semibold text-slate-800">{selectedEvent.actor}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Timestamp:</span>
                  <span className="text-slate-800">{new Date(selectedEvent.created_at).toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-0.5">Event Type:</span>
                  <span className="font-semibold text-slate-800">{selectedEvent.event_type}</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-slate-600">Payload Details (JSON):</span>
                  <button
                    onClick={() => handleCopyDetails(selectedEvent.details)}
                    className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-medium"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
                <div className="bg-slate-900 text-slate-100 p-4 rounded-xl font-mono text-xs overflow-x-auto max-h-80 shadow-inner">
                  <pre className="whitespace-pre-wrap">{JSON.stringify(selectedEvent.details, null, 2)}</pre>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <Link
                to={`/journey?payment_id=${encodeURIComponent(selectedEvent.payment_id)}`}
                className="text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline flex items-center gap-1"
              >
                View Full Payment Journey
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
