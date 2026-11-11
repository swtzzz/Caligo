import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Sparkles,
  PhoneCall,
  Lock,
  AlertTriangle,
  ArrowLeft,
  User,
  Clock,
  FileCheck,
  Building2,
  Info,
} from 'lucide-react';
import { integrityApi } from '../api/integrity';
import { HoldDetail } from '../types';
import { Card } from '../components/common/Card';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';

export const HoldDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const holdId = Number(id);
  const queryClient = useQueryClient();
  const { currentUser, canApprove, canReject, canVerify } = useUser();
  const { showSuccess, showError, showInfo } = useToast();

  // Approve Form State
  const [approveChannel, setApproveChannel] = useState('PHONE_CALL');
  const [approveNotes, setApproveNotes] = useState('');

  // Reject Form State
  const [rejectNotes, setRejectNotes] = useState('');

  // Verification Checklist Modal State
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    channel: string;
    checklist: string[];
    source: string;
  } | null>(null);

  // Fetch Hold Details
  const {
    data: hold,
    isLoading: loadingHold,
    error: holdError,
  } = useQuery({
    queryKey: ['hold', holdId],
    queryFn: () => integrityApi.getHoldDetail(holdId),
    enabled: !isNaN(holdId),
  });

  // Fetch AI Explanation (cached on backend)
  const {
    data: explanationData,
    isLoading: loadingExplanation,
  } = useQuery({
    queryKey: ['hold-explanation', holdId],
    queryFn: () => integrityApi.getHoldExplanation(holdId),
    enabled: !isNaN(holdId),
  });

  // Verification Request Mutation
  const verifyRequestMutation = useMutation({
    mutationFn: (channel: string) => integrityApi.requestVerification(holdId, channel),
    onSuccess: (data) => {
      setVerificationResult({
        channel: data.channel,
        checklist: data.checklist,
        source: data.source,
      });
      setShowChecklistModal(true);
      showSuccess(`Verification checklist generated (Source: ${data.source.toUpperCase()}).`);
      queryClient.invalidateQueries({ queryKey: ['audit'] });
    },
    onError: (err: any) => {
      showError(err.message || 'Failed to request verification checklist.');
    },
  });

  // Approve Mutation
  const approveMutation = useMutation({
    mutationFn: () => integrityApi.approveHold(holdId, approveChannel, approveNotes),
    onSuccess: (res) => {
      showSuccess(`Hold #${holdId} APPROVED. Payment cleared for disbursement.`);
      setApproveNotes('');
      queryClient.invalidateQueries({ queryKey: ['hold', holdId] });
      queryClient.invalidateQueries({ queryKey: ['holds'] });
      queryClient.invalidateQueries({ queryKey: ['audit'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    },
    onError: (err: any) => {
      showError(err.message || 'Approval failed.');
    },
  });

  // Reject Mutation
  const rejectMutation = useMutation({
    mutationFn: () => integrityApi.rejectHold(holdId, rejectNotes),
    onSuccess: (res) => {
      showError(`Hold #${holdId} permanently REJECTED. Instruction remains BLOCKED.`);
      setRejectNotes('');
      queryClient.invalidateQueries({ queryKey: ['hold', holdId] });
      queryClient.invalidateQueries({ queryKey: ['holds'] });
      queryClient.invalidateQueries({ queryKey: ['audit'] });
    },
    onError: (err: any) => {
      showError(err.message || 'Rejection failed.');
    },
  });

  if (loadingHold) {
    return <LoadingSpinner label="Loading hold investigation..." fullHeight />;
  }

  if (holdError || !hold) {
    return (
      <div className="text-center py-12">
        <h3 className="text-base font-bold text-slate-800">Hold #{id} not found</h3>
        <Link to="/holds" className="text-brand-600 text-xs mt-2 inline-block font-semibold">
          &larr; Back to Holds Queue
        </Link>
      </div>
    );
  }

  const isHoldOpen = hold.status === 'OPEN';
  const isSameUserAsCreator = currentUser.id.toLowerCase() === hold.created_by.toLowerCase();

  return (
    <div className="space-y-8 animate-fade-in max-w-5xl mx-auto">
      {/* Top Breadcrumb & Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <Link to="/holds" className="text-xs text-brand-600 hover:underline flex items-center gap-1 mb-1 font-semibold">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Holds Queue</span>
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">Hold Investigation #{hold.id}</h1>
            <StatusBadge status={hold.status} size="lg" />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Associated with Payment <code className="font-mono font-bold text-slate-700">{hold.payment_id}</code> (Instruction #{hold.instruction_id})
          </p>
        </div>

        {/* Action: Request Verification Checklist */}
        {isHoldOpen && (
          <button
            onClick={() => verifyRequestMutation.mutate('PHONE_CALL')}
            disabled={verifyRequestMutation.isPending || !canVerify}
            className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-purple-200" />
            <span>{verifyRequestMutation.isPending ? 'Generating...' : 'Request Verification Checklist'}</span>
          </button>
        )}
      </div>

      {/* Destination Diff: Side-by-Side Comparison */}
      <Card title="Disbursement Destination Comparison" subtitle="Visual invariant comparison between vetted vendor record and requested destination">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          {/* Approved Destination */}
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-900 text-xs flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Approved Destination (On File)</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                Ground Truth
              </span>
            </div>
            <div className="p-3 bg-white rounded-lg border border-emerald-200 font-mono text-sm font-bold text-emerald-800 break-all select-all">
              {hold.old_destination || '(Unknown supplier / No prior record)'}
            </div>
            <p className="text-[11px] text-slate-500">
              Verified corporate routing number or payout email registered in vendor master records.
            </p>
          </div>

          {/* Requested Destination */}
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-rose-900 text-xs flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Requested Destination (Disputed)</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                Incoming Instruction
              </span>
            </div>
            <div className="p-3 bg-white rounded-lg border border-rose-300 font-mono text-sm font-bold text-rose-700 break-all select-all">
              {hold.requested_destination}
            </div>
            <p className="text-[11px] text-slate-500">
              The destination provided on the incoming payment instruction that triggered compliance hold.
            </p>
          </div>
        </div>

        {/* Risk Flags & Audit Reason */}
        <div className="mt-6 pt-4 border-t border-slate-100 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700">Identified Risk Flags:</span>
            {hold.risk_flags.map((flag) => (
              <StatusBadge key={flag} status={flag} size="sm" />
            ))}
          </div>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700">
            <span className="font-semibold text-slate-900">Trigger Rationale: </span>
            {hold.reason}
          </div>
        </div>
      </Card>

      {/* Advisory AI Risk Explanation Box */}
      <Card
        title={
          <div className="flex items-center gap-2 text-purple-900 flex-wrap">
            <Sparkles className="w-4 h-4 text-purple-600" />
            <span>AI Risk Explanation</span>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-300">
              AI is advisory only
            </span>
          </div>
        }
        subtitle="Automated analysis of flagged risk factors to assist compliance reviewer investigation"
        className="border-purple-200 bg-gradient-to-br from-purple-50/40 via-white to-white"
      >
        <div className="space-y-3 text-xs">
          {loadingExplanation ? (
            <div className="flex items-center gap-2 text-slate-400 py-2">
              <Sparkles className="w-4 h-4 text-purple-500 animate-spin" />
              <span>Generating advisory risk explanation...</span>
            </div>
          ) : (
            <div className="p-4 bg-white/80 rounded-xl border border-purple-200 text-slate-700 leading-relaxed text-sm">
              <p className="font-medium">
                {explanationData?.explanation ||
                  hold.ai_explanation ||
                  'Risk explanation is currently unavailable. Review flagged risk indicators directly.'}
              </p>
              {explanationData?.cached && (
                <div className="mt-2 text-[10px] text-purple-600 font-semibold uppercase tracking-wider flex items-center gap-1">
                  <span>✓ Served from database cache</span>
                </div>
              )}
            </div>
          )}

          <div className="p-2.5 bg-purple-100/50 rounded-lg text-purple-800 text-[11px] flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-purple-600 shrink-0" />
            <span>
              Architectural Invariant: Advisory AI never makes ALLOW/HOLD decisions, never approves holds, and never mutates payment status.
            </span>
          </div>
        </div>
      </Card>

      {/* Verification Records History (if any) */}
      {hold.verifications.length > 0 && (
        <Card title="Recorded Out-of-Band Verifications" subtitle="Cryptographically audited proof of independent confirmation">
          <div className="divide-y divide-slate-100 text-xs">
            {hold.verifications.map((v) => (
              <div key={v.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between font-semibold text-slate-800">
                  <span className="flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verified via {v.channel} by {v.verifier}</span>
                  </span>
                  <span className="text-slate-400 font-normal">
                    {new Date(v.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200 text-slate-600 font-mono text-[11px]">
                  {v.notes}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Resolution Section: Approve / Reject Actions */}
      <Card
        title="Compliance Hold Resolution"
        subtitle={
          isHoldOpen
            ? 'Only independent compliance reviewers may resolve holds. Evidence notes are mandatory.'
            : `Hold was resolved as ${hold.status} by ${hold.resolved_by || 'system'}.`
        }
      >
        {!isHoldOpen ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex items-center justify-between">
            <div>
              <span className="font-bold text-slate-800">Hold Resolution Finalized: </span>
              Status is <strong className="text-slate-900">{hold.status}</strong>. Resolved by{' '}
              <span className="font-semibold">{hold.resolved_by}</span> on{' '}
              {hold.resolved_at ? new Date(hold.resolved_at).toLocaleString() : 'N/A'}.
            </div>
            <StatusBadge status={hold.status} />
          </div>
        ) : (
          <div className="space-y-6 text-xs">
            {/* Segregation of Duties Warning */}
            {isSameUserAsCreator && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold">Segregation of Duties Enforcement</strong>
                  You are currently logged in as <code className="bg-amber-100 px-1 rounded">{currentUser.id}</code>, who created this check.
                  The backend strictly enforces that approvals require an independent verifier (HTTP 403). Switch to <strong>Bob (Verifier)</strong> or <strong>Admin</strong> in the top bar to approve.
                </div>
              </div>
            )}

            {!canApprove && (
              <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 flex items-start gap-2">
                <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  Role <strong className="capitalize">{currentUser.role}</strong> cannot resolve holds. Switch to <strong>Bob (Verifier)</strong> or <strong>Admin</strong> in the top bar.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Form 1: Approve Form */}
              <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/20 space-y-4">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Approve Hold & Release Funds</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Updates instruction to APPROVED, updates the supplier's approved destination to the verified new account, and adds a DestinationHistory entry.
                </p>

                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Verification Channel <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={approveChannel}
                      onChange={(e) => setApproveChannel(e.target.value)}
                      disabled={!canApprove}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                    >
                      <option value="PHONE_CALL">Telephone Call (File Number)</option>
                      <option value="VENDOR_PORTAL">Encrypted Vendor Portal</option>
                      <option value="EXECUTIVE_DIRECT">In-Person / Executive Direct</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Evidence & Verification Notes <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={approveNotes}
                      onChange={(e) => setApproveNotes(e.target.value)}
                      disabled={!canApprove}
                      placeholder="e.g. Called vendor CFO John at +1-555-0199 on file. Confirmed new bank routing number due to corporate entity merger."
                      className="w-full p-2.5 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => approveMutation.mutate()}
                    disabled={!canApprove || !approveNotes.trim() || approveMutation.isPending}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold rounded-lg shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{approveMutation.isPending ? 'Releasing Hold...' : 'Approve & Release Payment'}</span>
                  </button>
                </div>
              </div>

              {/* Form 2: Reject Form */}
              <div className="p-5 rounded-xl border border-rose-200 bg-rose-50/20 space-y-4">
                <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                  <XCircle className="w-4 h-4 text-rose-600" />
                  <span>Reject Hold & Permanently Block</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Sets Hold to REJECTED. The payment instruction is permanently BLOCKED from disbursement.
                </p>

                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Rejection Justification Notes <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={5}
                      value={rejectNotes}
                      onChange={(e) => setRejectNotes(e.target.value)}
                      disabled={!canReject}
                      placeholder="e.g. Vendor contact confirmed they never requested account update. Phishing / spoofing attempt confirmed."
                      className="w-full p-2.5 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => rejectMutation.mutate()}
                    disabled={!canReject || !rejectNotes.trim() || rejectMutation.isPending}
                    className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-bold rounded-lg shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{rejectMutation.isPending ? 'Rejecting...' : 'Reject & Block Payment'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Verification Checklist Modal */}
      {showChecklistModal && verificationResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-scale-up space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Independent Verification Checklist
                </h3>
              </div>
              <button
                onClick={() => setShowChecklistModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-600">Verification Source:</span>
              <span
                className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase ${
                  verificationResult.source === 'ai'
                    ? 'bg-purple-100 text-purple-800 border border-purple-200'
                    : 'bg-slate-200 text-slate-800'
                }`}
              >
                {verificationResult.source === 'ai' ? 'Advisory AI Generated' : 'Static Fallback Template'}
              </span>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-slate-800">Standard Operating Steps:</p>
              <ul className="space-y-2 text-slate-700">
                {verificationResult.checklist.map((step, idx) => (
                  <li key={idx} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/50 flex items-start gap-2">
                    <span className="font-bold text-purple-600 mt-0.5 shrink-0">✓</span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowChecklistModal(false)}
                className="px-4 py-2 bg-brand-600 text-white rounded-lg font-bold text-xs hover:bg-brand-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

