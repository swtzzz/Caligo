import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Clock,
  ArrowRight,
  ExternalLink,
  Lock,
  UserCheck,
  FileText,
  DollarSign,
  RefreshCw,
  Info,
  Play,
  XCircle,
} from 'lucide-react';
import { integrityApi } from '../api/integrity';
import { executePayment, getRecoveryEvents } from '../api/recovery';
import { StatusBadge } from '../components/common/StatusBadge';
import { Card } from '../components/common/Card';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../context/ToastContext';
import { ApiError, ExecutePaymentResult } from '../types';

export const PaymentJourneyPage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryPaymentId = searchParams.get('payment_id') || '';
  const [searchInput, setSearchInput] = useState(queryPaymentId);
  const [activePaymentId, setActivePaymentId] = useState(queryPaymentId);

  // Execution state
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<ExecutePaymentResult | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<{ error: string; message: string; hold_id?: number | null } | null>(null);

  useEffect(() => {
    if (queryPaymentId) {
      setSearchInput(queryPaymentId);
      setActivePaymentId(queryPaymentId);
      setExecutionResult(null);
      setBlockedNotice(null);
    }
  }, [queryPaymentId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed) {
      setActivePaymentId(trimmed);
      setSearchParams({ payment_id: trimmed });
      setExecutionResult(null);
      setBlockedNotice(null);
    }
  };

  const handleQuickSelect = (id: string) => {
    setSearchInput(id);
    setActivePaymentId(id);
    setSearchParams({ payment_id: id });
    setExecutionResult(null);
    setBlockedNotice(null);
  };

  // 1. Fetch Audit Trail for this payment
  const {
    data: auditEvents,
    isLoading: isAuditLoading,
    error: auditError,
    refetch: refetchAudit,
  } = useQuery({
    queryKey: ['auditEvents', activePaymentId],
    queryFn: () => integrityApi.getAuditLogs(activePaymentId),
    enabled: !!activePaymentId,
  });

  // 2. Fetch Integrity Status (Tamper-check guaranteed)
  const {
    data: integrityStatus,
    isLoading: isStatusLoading,
    error: statusError,
    refetch: refetchStatus,
  } = useQuery({
    queryKey: ['integrityStatus', activePaymentId],
    queryFn: () => integrityApi.getIntegrityStatus(activePaymentId),
    enabled: !!activePaymentId,
    retry: false,
  });

  // 3. Fetch Downstream Recovery Events (Mock or Live Dev Stub depending on VITE_USE_MOCK_RECOVERY)
  const {
    data: recoveryEvents = [],
    isLoading: isRecoveryLoading,
    refetch: refetchRecovery,
  } = useQuery({
    queryKey: ['recoveryEvents', activePaymentId],
    queryFn: () => getRecoveryEvents(activePaymentId),
    enabled: !!activePaymentId,
  });

  const isApproved = integrityStatus?.integrity_status === 'APPROVED';
  const isBlocked = integrityStatus?.integrity_status === 'BLOCKED';

  // Handle payment execution attempt
  const handleExecutePayment = async () => {
    if (!activePaymentId) return;
    setIsExecuting(true);
    setBlockedNotice(null);

    try {
      const res = await executePayment(activePaymentId);
      setExecutionResult(res);
      showSuccess(`Payment executed successfully! PayPal Txn: ${res.paypal_transaction_id}`);
      refetchAudit();
      refetchStatus();
      refetchRecovery();
    } catch (err: any) {
      if (err instanceof ApiError) {
        setBlockedNotice({
          error: err.errorCode,
          message: err.message,
          hold_id: integrityStatus?.hold_id,
        });
        showError(`HTTP ${err.statusCode} ${err.errorCode}: ${err.message}`);
      } else {
        showError(err.message || 'Payment execution failed');
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case 'INSTRUCTION_SUBMITTED':
      case 'INTEGRITY_CHECK_PERFORMED':
        return <FileText className="w-5 h-5 text-blue-600" />;
      case 'HOLD_PLACED':
        return <AlertTriangle className="w-5 h-5 text-amber-600" />;
      case 'VERIFICATION_REQUESTED':
        return <UserCheck className="w-5 h-5 text-indigo-600" />;
      case 'HOLD_APPROVED':
        return <ShieldCheck className="w-5 h-5 text-emerald-600" />;
      case 'HOLD_REJECTED':
        return <ShieldAlert className="w-5 h-5 text-rose-600" />;
      case 'DESTINATION_UPDATED':
        return <CheckCircle className="w-5 h-5 text-teal-600" />;
      case 'TAMPER_DETECTED':
      case 'TAMPER_DETECTED_INTEGRITY_MISMATCH':
        return <ShieldAlert className="w-5 h-5 text-rose-600" />;
      default:
        return <Clock className="w-5 h-5 text-slate-500" />;
    }
  };

  const getEventBadgeColor = (eventType: string) => {
    switch (eventType) {
      case 'HOLD_APPROVED':
      case 'DESTINATION_UPDATED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'HOLD_PLACED':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'HOLD_REJECTED':
      case 'TAMPER_DETECTED':
      case 'TAMPER_DETECTED_INTEGRITY_MISMATCH':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'VERIFICATION_REQUESTED':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      default:
        return 'bg-blue-50 text-blue-700 border-blue-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Payment Journey & Audit Trail</h1>
          <p className="text-sm text-slate-500 mt-1">
            Complete lifecycle timeline verifying pre-payment integrity, independent verification, and downstream settlement.
          </p>
        </div>

        {/* Quick Demo Pre-fills */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Demo Quick Links:</span>
          <button
            type="button"
            onClick={() => handleQuickSelect('PAY-DEMO-SCENARIO-1')}
            className="px-2.5 py-1 text-xs font-medium rounded bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
          >
            Scenario 1 (Legit)
          </button>
          <button
            type="button"
            onClick={() => handleQuickSelect('PAY-DEMO-SCENARIO-2')}
            className="px-2.5 py-1 text-xs font-medium rounded bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors"
          >
            Scenario 2 (Scam)
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <Card className="p-4 shadow-sm">
        <form onSubmit={handleSearch} className="flex items-center gap-3">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-5 h-5" />
            </div>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Enter Payment ID (e.g., PAY-DEMO-SCENARIO-1 or custom)..."
              className="block w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2 bg-brand-500 hover:bg-brand-600 text-white font-medium text-sm rounded-lg transition-colors flex items-center gap-2"
          >
            <Search className="w-4 h-4" />
            Track Journey
          </button>
        </form>
      </Card>

      {!activePaymentId ? (
        <EmptyState
          title="No Payment Selected"
          description="Enter a payment ID above or click one of the quick scenario links to view its full integrity journey and audit trail."
          action={
            <button
              type="button"
              onClick={() => handleQuickSelect('PAY-DEMO-SCENARIO-1')}
              className="px-3.5 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              Try Demo Scenario 1
            </button>
          }
        />
      ) : isAuditLoading || isStatusLoading ? (
        <div className="py-16 flex flex-col items-center justify-center">
          <LoadingSpinner size="lg" label="Loading payment integrity timeline..." />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Integrity Status Summary Card & Execution Trigger */}
          {integrityStatus && (
            <Card className="p-5 border-l-4 border-l-brand-500 shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono font-bold text-lg text-slate-900">{integrityStatus.payment_id}</span>
                    <StatusBadge status={integrityStatus.integrity_status} />
                    <StatusBadge status={integrityStatus.decision} />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Cryptographic Seal (SHA-256):</span>
                    <span className="font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                      {integrityStatus.integrity_hash.slice(0, 16)}...{integrityStatus.integrity_hash.slice(-8)}
                    </span>
                  </div>
                </div>

                {/* Actions: View Hold, Execute Payment Stub, Refresh */}
                <div className="flex items-center gap-3 flex-wrap">
                  {integrityStatus.hold_id && (
                    <Link
                      to={`/holds/${integrityStatus.hold_id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100 transition-colors"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      View Hold #{integrityStatus.hold_id}
                    </Link>
                  )}

                  {/* Execute Payment Button (Guarded) */}
                  <button
                    type="button"
                    onClick={handleExecutePayment}
                    disabled={isExecuting}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all shadow-xs ${
                      isApproved
                        ? 'bg-purple-600 hover:bg-purple-700 text-white cursor-pointer hover:shadow'
                        : 'bg-slate-200 hover:bg-slate-300 text-slate-700 border border-slate-300'
                    }`}
                    title={
                      isApproved
                        ? 'Execute disbursement via guarded PayPal adapter'
                        : 'Simulate execute call to demonstrate 409 PAYMENT_BLOCKED guard'
                    }
                  >
                    <DollarSign className="w-4 h-4" />
                    {isExecuting ? 'Executing...' : isApproved ? 'Execute payment (stub)' : 'Test Execute Guard (Expect 409)'}
                  </button>

                  <button
                    onClick={() => {
                      refetchAudit();
                      refetchStatus();
                      refetchRecovery();
                    }}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                    title="Refresh Status"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          )}

          {/* Blocked Guard Notice Banner (Displays 409 PAYMENT_BLOCKED) */}
          {(blockedNotice || isBlocked) && (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-4 flex items-start gap-3 shadow-xs animate-in fade-in">
              <ShieldAlert className="w-6 h-6 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-800 bg-rose-200/80 px-2 py-0.5 rounded border border-rose-300">
                    409 PAYMENT_BLOCKED
                  </span>
                  <span className="text-xs font-semibold text-rose-900">Pre-Payment Guard Enforcement Active</span>
                </div>
                <p className="text-xs text-rose-700 leading-relaxed">
                  {blockedNotice?.message ||
                    `Payment is blocked from execution because its integrity status is ${integrityStatus?.integrity_status}. No funds can leave until an independent compliance reviewer approves Hold #${integrityStatus?.hold_id || 'OPEN'}.`}
                </p>
                {integrityStatus?.hold_id && (
                  <div className="pt-1">
                    <Link
                      to={`/holds/${integrityStatus.hold_id}`}
                      className="text-xs font-bold text-rose-800 hover:text-rose-900 underline inline-flex items-center gap-1"
                    >
                      Resolve Hold #{integrityStatus.hold_id} in Holds Queue
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Execution Succeeded Banner */}
          {executionResult && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex items-start gap-3 shadow-xs">
              <CheckCircle className="w-6 h-6 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-emerald-900">Payment Disbursed Successfully</h4>
                <p className="text-xs text-emerald-700 mt-0.5">
                  Pre-payment integrity clearance verified. Disbursed under PayPal Transaction ID:{' '}
                  <span className="font-mono font-bold text-emerald-800">{executionResult.paypal_transaction_id}</span>
                </p>
              </div>
            </div>
          )}

          {/* Module Architecture Separation Banner */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-brand-500 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-800">Hackathon Architecture Notice:</span> This journey view illustrates how the
              <span className="font-semibold text-brand-600"> Payment-Instruction Integrity</span> module provides a cryptographically sealed pre-payment
              boundary. Only instructions with verified <span className="font-semibold text-emerald-700">APPROVED</span> status are released downstream to the
              <span className="font-semibold text-purple-700"> Payment Recovery & Execution</span> module owned by the teammate.
            </div>
          </div>

          {/* Vertical Lifecycle Timeline */}
          <Card className="p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 mb-6 flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-500" />
              End-to-End Lifecycle Timeline
            </h2>

            <div className="relative pl-6 sm:pl-8 space-y-8 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
              {/* Module 1: Pre-Payment Integrity Events (Real Audit Records) */}
              {auditEvents && auditEvents.length > 0 ? (
                auditEvents.map((evt, idx) => (
                  <div key={evt.id || idx} className="relative group">
                    {/* Circle Node */}
                    <div className="absolute -left-6 sm:-left-8 top-1 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-white border-2 border-brand-500 flex items-center justify-center shadow-xs">
                      {getEventIcon(evt.event_type)}
                    </div>

                    {/* Timeline Content */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${getEventBadgeColor(evt.event_type)}`}>
                            {evt.event_type}
                          </span>
                          <span className="text-xs text-slate-500 flex items-center gap-1">
                            <span className="font-medium text-slate-700">Actor:</span>
                            <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">{evt.actor}</span>
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 font-mono">
                          {new Date(evt.created_at).toLocaleString()}
                        </span>
                      </div>

                      {/* Plain-Language Event Summary */}
                      <div className="mt-2 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200/80 text-slate-800 leading-relaxed">
                        <div className="font-medium text-slate-900">
                          {evt.event_type === 'INTEGRITY_CHECK_PERFORMED' && (
                            <span>
                              Pre-payment integrity evaluation completed. Automated decision: <strong className="font-bold">{evt.details?.decision}</strong>. Status:{' '}
                              <strong className="font-bold">{evt.details?.integrity_status}</strong>.
                              {evt.details?.risk_flags?.length > 0 && ` Flags: ${evt.details.risk_flags.join(', ')}.`}
                            </span>
                          )}
                          {evt.event_type === 'HOLD_PLACED' && (
                            <span>
                              Automatic security HOLD #{evt.details?.hold_id} placed on payment. Reason: {evt.details?.reason}.
                            </span>
                          )}
                          {evt.event_type === 'VERIFICATION_REQUESTED' && (
                            <span>
                              Independent out-of-band verification requested via channel: <strong className="font-bold">{evt.details?.channel}</strong>.
                              Compliance checklist generated for reviewer.
                            </span>
                          )}
                          {evt.event_type === 'HOLD_APPROVED' && (
                            <span>
                              Compliance approval granted by <strong className="font-bold">{evt.actor}</strong>. Approved new destination:{' '}
                              <code className="bg-slate-200 px-1 py-0.5 rounded text-[11px]">{evt.details?.updated_destination}</code>. Evidence recorded:{' '}
                              <em>"{evt.details?.notes}"</em>.
                            </span>
                          )}
                          {evt.event_type === 'HOLD_REJECTED' && (
                            <span className="text-rose-700">
                              Payment hold rejected by <strong className="font-bold">{evt.actor}</strong>. Instruction remains permanently BLOCKED. Reason:{' '}
                              <em>"{evt.details?.notes}"</em>.
                            </span>
                          )}
                          {evt.event_type === 'INTEGRITY_STATUS_RETRIEVED' && (
                            <span>
                              Cryptographic SHA-256 seal re-verified against live database records. Invariant check: <strong className="text-emerald-700">VALID</strong>.
                            </span>
                          )}
                          {evt.event_type?.includes('TAMPER') && (
                            <span className="text-rose-700 font-bold">
                              SECURITY BREACH ALERT: Stored instruction parameters differ from the sealed SHA-256 hash! Execution blocked.
                            </span>
                          )}
                          {evt.event_type === 'AI_ASSIST' && (
                            <span className="text-purple-800">
                              Advisory AI analysis performed (Advisory only — rules engine remains sole decision-maker).
                            </span>
                          )}
                          {!['INTEGRITY_CHECK_PERFORMED', 'HOLD_PLACED', 'VERIFICATION_REQUESTED', 'HOLD_APPROVED', 'HOLD_REJECTED', 'INTEGRITY_STATUS_RETRIEVED', 'AI_ASSIST'].includes(evt.event_type) && !evt.event_type?.includes('TAMPER') && (
                            <span>Audit event recorded: {evt.event_type}.</span>
                          )}
                        </div>

                        {/* Collapsible Technical JSON Payload */}
                        <details className="mt-2.5 pt-2 border-t border-slate-200 text-[11px] text-slate-500">
                          <summary className="cursor-pointer font-semibold text-brand-600 hover:text-brand-700 select-none">
                            Inspect Raw JSON Audit Payload
                          </summary>
                          <pre className="mt-2 p-2 bg-slate-900 text-slate-100 rounded-md font-mono text-[10px] overflow-x-auto whitespace-pre-wrap">
                            {JSON.stringify(evt.details, null, 2)}
                          </pre>
                        </details>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-sm text-slate-500 italic py-2">
                  No audit events found for {activePaymentId}. Try submitting an instruction first.
                </div>
              )}

              {/* Module Boundary Transition Indicator */}
              <div className="relative pl-0 py-2">
                <div className="border-t-2 border-dashed border-slate-300 flex items-center justify-center">
                  <span className="bg-slate-100 text-slate-500 text-xs px-3 py-1 rounded-full uppercase tracking-wider font-semibold -mt-3.5 border border-slate-300">
                    Hand-off to Downstream Execution Pipeline
                  </span>
                </div>
              </div>

              {/* Downstream Recovery & Payout Events from src/api/recovery.ts */}
              {recoveryEvents && recoveryEvents.length > 0 ? (
                recoveryEvents.map((recEvt, idx) => (
                  <div key={recEvt.event_id || idx} className="relative group">
                    <div className="absolute -left-6 sm:-left-8 top-1 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-purple-50 border-2 border-purple-500 flex items-center justify-center shadow-xs">
                      <DollarSign className="w-5 h-5 text-purple-600" />
                    </div>

                    <div className={`rounded-xl p-4 border transition-all ${
                      isApproved 
                        ? 'bg-purple-50/40 border-purple-200 shadow-xs' 
                        : 'bg-slate-50 border-slate-200 opacity-75'
                    }`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-300 uppercase">
                            {recEvt.event_type}
                          </span>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                            {import.meta.env.VITE_USE_MOCK_RECOVERY === 'false' ? 'DEV STUB PIPELINE' : 'MOCK - Teammate Module'}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 font-mono">
                          {recEvt.timestamp ? new Date(recEvt.timestamp).toLocaleString() : 'Pending'}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 mt-2">
                        {isApproved ? (
                          <>
                            <span className="font-semibold text-emerald-700">Integrity Check Passed:</span> SHA-256 seal verified.
                            Disbursed via PayPal Payouts API adapter.
                          </>
                        ) : isBlocked ? (
                          <>
                            <span className="font-semibold text-rose-700">Execution Blocked:</span> Payment instruction failed integrity verification or hold was rejected.
                            No payout API calls dispatched.
                          </>
                        ) : (
                          <>
                            <span className="font-semibold text-amber-700">Execution Held:</span> Payment instruction flagged for independent manual review.
                            Downstream execution paused pending compliance approval.
                          </>
                        )}
                      </p>

                      <div className="mt-3 p-3 bg-white rounded-lg border border-purple-200 text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Status:</span>
                          <span className="font-semibold text-purple-700">{recEvt.status}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Disbursed Amount:</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {recEvt.amount.toFixed(2)} {recEvt.currency}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">PayPal Reference:</span>
                          <span className="font-mono text-purple-700 font-medium">{recEvt.paypal_reference}</span>
                        </div>
                        <div className="text-slate-500 mt-1">Audit Ledger Note:</div>
                        <div className="text-slate-700 italic bg-purple-50/50 p-2 rounded border border-purple-100 text-xs">
                          "{recEvt.notes}"
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="relative group">
                  <div className="absolute -left-6 sm:-left-8 top-1 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-slate-100 border-2 border-slate-300 flex items-center justify-center shadow-xs">
                    <Clock className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500 italic">
                    Awaiting payment execution clearance. The teammate's Payment Execution & Recovery pipeline will record disbursement events here once approved.
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
