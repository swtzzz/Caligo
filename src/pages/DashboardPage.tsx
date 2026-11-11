import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Ban,
  FileText,
  ArrowRight,
  Sparkles,
  Lock,
  Building2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { integrityApi } from '../api/integrity';
import { Card } from '../components/common/Card';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useToast } from '../context/ToastContext';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();
  const [isResetting, setIsResetting] = useState(false);

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      await integrityApi.resetDemoData();
      await queryClient.invalidateQueries();
      showSuccess('Demo data reset successfully! Fresh suppliers and records loaded.');
    } catch (err: any) {
      showError(err.message || 'Failed to reset demo data');
    } finally {
      setIsResetting(false);
    }
  };

  // Fetch holds to compute summary statistics
  const { data: holds = [], isLoading: loadingHolds } = useQuery({
    queryKey: ['holds'],
    queryFn: () => integrityApi.getHolds(),
  });

  // Fetch audit events
  const { data: audits = [], isLoading: loadingAudits } = useQuery({
    queryKey: ['audit'],
    queryFn: () => integrityApi.getAuditLogs(),
  });

  // Fetch suppliers count
  const { data: suppliers = [], isLoading: loadingSuppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => integrityApi.getSuppliers(),
  });

  const openHoldsCount = holds.filter((h) => h.status === 'OPEN').length;
  const approvedHoldsCount = holds.filter((h) => h.status === 'APPROVED').length;
  const rejectedHoldsCount = holds.filter((h) => h.status === 'REJECTED').length;

  const isLoading = loadingHolds || loadingAudits || loadingSuppliers;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-brand-700 to-brand-600 rounded-2xl p-8 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-xs text-xs font-semibold mb-3 border border-white/20">
            <Lock className="w-3.5 h-3.5 text-brand-100" />
            <span>Pre-Disbursement Integrity Firewall</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Payment-Instruction Integrity
          </h1>
          <p className="mt-2 text-slate-200 text-sm leading-relaxed">
            Eliminating Business Email Compromise (BEC) and invoice manipulation before any funds leave PayPal.
            Every payment is cryptographically sealed with a SHA-256 invariant.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => navigate('/instructions/new?scenario=legit')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-xs shadow-sm transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Run Scenario 1: Legit Payment (ALLOW)</span>
            </button>
            <button
              onClick={() => navigate('/instructions/new?scenario=scam')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs shadow-sm transition"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Run Scenario 2: BEC Scam (HOLD)</span>
            </button>
          </div>
        </div>
      </div>

      {/* How This Works Banner */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600 flex-shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <span>How This Works: Invariant Pre-Payment Defense</span>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Core Safety Rules
              </span>
            </h3>
            <div className="text-xs text-slate-600 space-y-1.5 mt-2 leading-relaxed">
              <p className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-900">1. Check before payment:</span> The deterministic rules engine verifies supplier and destination match before any money moves.
              </p>
              <p className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-900">2. Hold if changed:</span> Any altered bank destination or BEC urgency triggers an automatic compliance HOLD and seals the record with SHA-256.
              </p>
              <p className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-900">3. Verify independently, then release:</span> An independent compliance officer verifies out-of-band via phone on file to release funds.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start md:self-center flex-shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
          <button
            onClick={handleResetDemo}
            disabled={isResetting}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            title="Reset demo data to initial state"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
            <span>{isResetting ? 'Resetting...' : 'Reset Demo Data'}</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Open Compliance Holds</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {isLoading ? '...' : openHoldsCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Requires Out-of-Band Call</span>
            <Link to="/holds?status=OPEN" className="font-semibold text-brand-600 hover:underline">
              View Queue &rarr;
            </Link>
          </div>
        </Card>

        <Card className="border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Verified Approvals</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {isLoading ? '...' : approvedHoldsCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Destination Updated</span>
            <Link to="/holds?status=APPROVED" className="font-semibold text-brand-600 hover:underline">
              View Approved &rarr;
            </Link>
          </div>
        </Card>

        <Card className="border-l-4 border-l-rose-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Permanently Blocked</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {isLoading ? '...' : rejectedHoldsCount}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Ban className="w-6 h-6" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Fraud Attempts Thwarted</span>
            <Link to="/holds?status=REJECTED" className="font-semibold text-brand-600 hover:underline">
              View Blocked &rarr;
            </Link>
          </div>
        </Card>

        <Card className="border-l-4 border-l-brand-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Vetted Suppliers</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {isLoading ? '...' : suppliers.length}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <Building2 className="w-6 h-6" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Registered Master Accounts</span>
            <Link to="/suppliers" className="font-semibold text-brand-600 hover:underline">
              Manage &rarr;
            </Link>
          </div>
        </Card>
      </div>

      {/* Main Content Grid: Recent Holds & Invariants */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Recent Audit Trail */}
        <div className="lg:col-span-2 space-y-6">
          <Card
            title="Recent Audit Events"
            subtitle="Immutable event log of security checks, holds, and approvals"
            action={
              <Link to="/audit" className="text-xs font-semibold text-brand-600 hover:underline flex items-center gap-1">
                <span>View Full Log</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          >
            {loadingAudits ? (
              <LoadingSpinner label="Loading audit trail..." />
            ) : audits.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                No audit events recorded yet. Run a payment check to generate events.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {audits.slice(-5).reverse().map((ev) => (
                  <div key={ev.id} className="py-3 flex items-center justify-between text-xs gap-4">
                    <div className="flex items-center gap-3">
                      <StatusBadge status={ev.event_type} size="sm" />
                      <div>
                        <span className="font-semibold text-slate-800">{ev.payment_id}</span>
                        <span className="text-slate-400 ml-2">by {ev.actor}</span>
                      </div>
                    </div>
                    <span className="text-slate-400 shrink-0">
                      {new Date(ev.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Quick Scenario Guides */}
          <Card title="Judge Demo Walkthrough Scenarios">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40">
                <div className="font-bold text-emerald-900 text-sm mb-1 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Scenario 1: Legit Invoice</span>
                </div>
                <p className="text-slate-600 mb-3">
                  Destination matches supplier’s approved record (<code className="bg-emerald-100/60 px-1 rounded text-emerald-800">supplier@business.com</code>). Rules engine yields <strong>ALLOW</strong> with <strong>APPROVED</strong> status.
                </p>
                <Link
                  to="/instructions/new?scenario=legit"
                  className="font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                >
                  Load Scenario 1 &rarr;
                </Link>
              </div>

              <div className="p-4 rounded-xl border border-rose-100 bg-rose-50/40">
                <div className="font-bold text-rose-900 text-sm mb-1 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Scenario 2: BEC Scam & Hold Release</span>
                </div>
                <p className="text-slate-600 mb-3">
                  Invoice lists fake destination (<code className="bg-rose-100/60 px-1 rounded text-rose-800">fake-supplier@example.com</code>). Rules engine triggers <strong>HOLD</strong>. Independent verifier approves with out-of-band evidence.
                </p>
                <Link
                  to="/instructions/new?scenario=scam"
                  className="font-semibold text-rose-700 hover:underline inline-flex items-center gap-1"
                >
                  Load Scenario 2 &rarr;
                </Link>
              </div>
            </div>
          </Card>
        </div>

        {/* Right 1 Col: Security Architecture Rules */}
        <div className="space-y-6">
          <Card title="System Invariants & Guarantees" className="bg-slate-900 text-white border-slate-800">
            <ul className="space-y-4 text-xs text-slate-300">
              <li className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                  ✓
                </div>
                <div>
                  <strong className="text-white block mb-0.5">Deterministic Rules Engine</strong>
                  AI never makes ALLOW/HOLD decisions. Zero external dependencies govern approval gates.
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                  ✓
                </div>
                <div>
                  <strong className="text-white block mb-0.5">SHA-256 Tamper Protection</strong>
                  Seals <code className="text-brand-300 text-[10px]">supplier_id | destination | amount | currency</code>. Any DB alteration immediately demotes status to BLOCKED.
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                  ✓
                </div>
                <div>
                  <strong className="text-white block mb-0.5">Strict Segregation of Duties</strong>
                  A user cannot approve a check they submitted (enforced with HTTP 403).
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-300 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                </div>
                <div>
                  <strong className="text-white block mb-0.5">Advisory AI Guardrails</strong>
                  AI pre-fills forms and provides out-of-band checklists, with prompt-injection isolation.
                </div>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
};

