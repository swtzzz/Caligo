import React from 'react';
import { Card } from '../components/common/Card';
import { Shield, ArrowRight, ExternalLink, RefreshCw, Cpu, Layers, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export const RecoveryPlaceholderPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Payment Recovery Module</h1>
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-800 border border-amber-300">
            Teammate Module (Work in Progress)
          </span>
        </div>
        <p className="text-sm text-slate-500 mt-1">
          Downstream automated clawback, dispute handling, and transaction reconciliation via the shared PayPal adapter.
        </p>
      </div>

      {/* Hero Card */}
      <Card className="p-6 border-l-4 border-l-purple-500 bg-gradient-to-br from-white to-purple-50/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-slate-900">Module Responsibility & Scope</h2>
            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              While the <span className="font-semibold text-brand-600">Payment-Instruction Integrity</span> module
              prevents unauthorized disbursements before money leaves the bank account, the{' '}
              <span className="font-semibold text-purple-700">Payment Recovery</span> module responds if an anomaly is detected
              post-execution (e.g. vendor account takeover reported after payment release).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/journey"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shadow-xs"
            >
              <span>View Mock Integration</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </Card>

      {/* Architectural Flow Diagram */}
      <Card className="p-6">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-6 flex items-center gap-2">
          <Layers className="w-4 h-4 text-brand-500" />
          End-to-End Pipeline & Integration Contracts
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {/* Step 1: My Module */}
          <div className="bg-white border-2 border-brand-500/80 rounded-xl p-5 shadow-xs relative">
            <div className="text-xs font-bold uppercase tracking-wider text-brand-600 mb-2">My Module (Active)</div>
            <h4 className="text-base font-bold text-slate-900 mb-2">1. Pre-Payment Integrity</h4>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Rules engine checks destination drift, BEC urgency markers, and anomalies. Produces cryptographic SHA-256 seal.
            </p>
            <div className="text-xs font-mono bg-slate-100 p-2 rounded text-slate-700 border border-slate-200">
              Contract: <span className="text-brand-600 font-semibold">APPROVED</span> status required
            </div>
          </div>

          {/* Step 2: Adapter */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 shadow-xs relative">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Shared Infrastructure</div>
            <h4 className="text-base font-bold text-slate-900 mb-2">2. PayPal Adapter</h4>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Shared client wrapping PayPal Payouts & Dispute APIs. Disburses funds only when sealed integrity hash validates.
            </p>
            <div className="text-xs font-mono bg-white p-2 rounded text-slate-700 border border-slate-200">
              Path: <span className="text-slate-600">integrations/paypal/</span>
            </div>
          </div>

          {/* Step 3: Teammate Module */}
          <div className="bg-purple-50/50 border-2 border-purple-300 rounded-xl p-5 shadow-xs relative">
            <div className="text-xs font-bold uppercase tracking-wider text-purple-700 mb-2">Teammate Module</div>
            <h4 className="text-base font-bold text-slate-900 mb-2">3. Post-Payment Recovery</h4>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Automated clawback triggers, PayPal chargeback tracking, and ERP ledger reconciliation if breaches occur post-settlement.
            </p>
            <div className="text-xs font-mono bg-white p-2 rounded text-slate-700 border border-purple-200">
              Path: <span className="text-purple-700 font-semibold">modules/payment_recovery/</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Planned Features */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 rounded-lg bg-purple-100 text-purple-700">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-900">Dispute & Recovery API</h4>
              <p className="text-xs text-slate-500">Automated clawback handling</p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 space-y-2.5">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
              <span>Real-time webhook ingestion for late vendor notifications or fraud complaints.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
              <span>Direct execution of PayPal disputes and automated evidence submission.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
              <span>Automated bank recall requests via ACH/Fedwire fallback.</span>
            </li>
          </ul>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 rounded-lg bg-teal-100 text-teal-700">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-900">Recovery Reconciliation Ledger</h4>
              <p className="text-xs text-slate-500">Post-recovery auditing</p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 space-y-2.5">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
              <span>Matches returned / clawed-back funds against original Payment Instruction ID.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
              <span>Synchronizes status changes back to the unified audit log.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
              <span>Maintains accounting parity across enterprise ERPs (SAP, NetSuite).</span>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
};

