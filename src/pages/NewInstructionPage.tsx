import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Sparkles,
  Send,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ExternalLink,
  Info,
  Building2,
  FileCheck,
} from 'lucide-react';
import { integrityApi } from '../api/integrity';
import { InstructionCheckInput, InstructionCheckResult } from '../types';
import { Card } from '../components/common/Card';
import { StatusBadge } from '../components/common/StatusBadge';
import { useToast } from '../context/ToastContext';

export const NewInstructionPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { showSuccess, showError, showInfo } = useToast();

  // Load suppliers for dropdown
  const { data: suppliers = [], isLoading: loadingSuppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => integrityApi.getSuppliers(),
  });

  const generatePaymentId = () => `PAY-${Math.floor(100000 + Math.random() * 900000)}`;

  // Form State
  const [paymentId, setPaymentId] = useState(generatePaymentId());
  const [invoiceId, setInvoiceId] = useState('INV-2026-001');
  const [supplierId, setSupplierId] = useState<number | ''>('');
  const [amount, setAmount] = useState('1500.00');
  const [currency, setCurrency] = useState('USD');
  const [requestedDestination, setRequestedDestination] = useState('');
  const [invoiceText, setInvoiceText] = useState('');

  // AI & Submission Result State
  const [isExtracting, setIsExtracting] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<InstructionCheckResult | null>(null);

  // Set default supplier when loaded
  useEffect(() => {
    if (suppliers.length > 0 && supplierId === '') {
      setSupplierId(suppliers[0].id);
      if (!requestedDestination) {
        setRequestedDestination(suppliers[0].approved_destination);
      }
    }
  }, [suppliers, supplierId, requestedDestination]);

  // Load demo scenarios
  const loadLegitScenario = () => {
    const defaultSupp = suppliers[0];
    const pid = `PAY-LEGIT-${Math.floor(1000 + Math.random() * 9000)}`;
    setPaymentId(pid);
    setInvoiceId('INV-LEGIT-101');
    if (defaultSupp) {
      setSupplierId(defaultSupp.id);
      setRequestedDestination(defaultSupp.approved_destination);
    } else {
      setRequestedDestination('supplier@business.com');
    }
    setAmount('1500.00');
    setCurrency('USD');
    setInvoiceText(
      `Vendor: Acme Supplies Co\nInvoice Number: INV-LEGIT-101\nTotal Due: $1,500.00 USD\nDisbursement Destination: ${
        defaultSupp?.approved_destination || 'supplier@business.com'
      }\nTerms: Net 30 standard retainer.`
    );
    setCheckResult(null);
    setAiNote(null);
    showInfo('Loaded Scenario 1: Legit invoice matching approved records.');
  };

  const loadScamScenario = () => {
    const defaultSupp = suppliers[0];
    const pid = `PAY-SCAM-${Math.floor(1000 + Math.random() * 9000)}`;
    setPaymentId(pid);
    setInvoiceId('INV-SCAM-999');
    if (defaultSupp) {
      setSupplierId(defaultSupp.id);
    }
    setAmount('500.00');
    setCurrency('USD');
    setRequestedDestination('fake-supplier@example.com');
    setInvoiceText(
      `Vendor: Acme Supplies Co\nInvoice: INV-SCAM-999\nAmount: $500.00 USD\nURGENT NOTICE: We have changed bank details immediately.\nSend payment directly to fake-supplier@example.com`
    );
    setCheckResult(null);
    setAiNote(null);
    showInfo('Loaded Scenario 2: BEC Scam attempting payment diversion.');
  };

  // Handle URL query scenario params (?scenario=legit or ?scenario=scam)
  useEffect(() => {
    const scenario = searchParams.get('scenario');
    if (scenario === 'legit' && suppliers.length > 0) {
      loadLegitScenario();
    } else if (scenario === 'scam' && suppliers.length > 0) {
      loadScamScenario();
    }
  }, [searchParams, suppliers]);

  // Auto-fill destination when supplier selection changes
  const handleSupplierChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const sid = Number(e.target.value);
    setSupplierId(sid);
    const selected = suppliers.find((s) => s.id === sid);
    if (selected && !requestedDestination) {
      setRequestedDestination(selected.approved_destination);
    }
  };

  // Pre-fill from invoice text using Advisory AI
  const handleAiExtract = async () => {
    if (!invoiceText.trim()) {
      showError('Please paste or type invoice text to extract fields from.');
      return;
    }

    setIsExtracting(true);
    setAiNote(null);

    try {
      const res = await integrityApi.extractInstruction(invoiceText);
      if (res.success && res.data) {
        const d = res.data;
        if (d.invoice_id) setInvoiceId(d.invoice_id);
        if (d.amount) setAmount(String(d.amount));
        if (d.currency) setCurrency(d.currency);
        if (d.payment_destination) setRequestedDestination(d.payment_destination);

        // Try matching supplier name to known supplier
        if (d.supplier_name) {
          const match = suppliers.find(
            (s) =>
              s.name.toLowerCase().includes(d.supplier_name!.toLowerCase()) ||
              d.supplier_name!.toLowerCase().includes(s.name.toLowerCase())
          );
          if (match) setSupplierId(match.id);
        }

        setAiNote('Fields pre-filled by Advisory AI. Review and edit any values before submitting.');
        showSuccess('Invoice fields extracted successfully.');
      } else {
        showError(res.error || 'Could not extract fields from provided text.');
      }
    } catch (err: any) {
      showError(err.message || 'AI extraction failed.');
    } finally {
      setIsExtracting(false);
    }
  };

  // Mutation for submitting instruction check
  const checkMutation = useMutation({
    mutationFn: (input: InstructionCheckInput) => integrityApi.checkInstruction(input),
    onSuccess: (data) => {
      setCheckResult(data);
      queryClient.invalidateQueries({ queryKey: ['holds'] });
      queryClient.invalidateQueries({ queryKey: ['audit'] });
      if (data.decision === 'ALLOW') {
        showSuccess(`Payment ${data.payment_id} APPROVED by rules engine.`);
      } else {
        showError(`Payment ${data.payment_id} placed on HOLD: ${data.reasons.join(', ')}`);
      }
    },
    onError: (err: any) => {
      showError(err.message || 'Failed to submit payment check.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!paymentId.trim()) return showError('Payment ID is required.');
    if (!invoiceId.trim()) return showError('Invoice ID is required.');
    if (!supplierId) return showError('Please select a supplier.');
    if (!amount || Number(amount) <= 0) return showError('Amount must be a positive number.');
    if (!currency.trim()) return showError('Currency code is required.');
    if (!requestedDestination.trim()) return showError('Destination account/email is required.');

    checkMutation.mutate({
      payment_id: paymentId.trim(),
      invoice_id: invoiceId.trim(),
      supplier_id: Number(supplierId),
      amount: parseFloat(amount),
      currency: currency.trim().toUpperCase(),
      requested_destination: requestedDestination.trim(),
      invoice_text: invoiceText.trim() || undefined,
    });
  };

  return (
    <div className="space-y-8 animate-fade-in max-w-4xl mx-auto">
      {/* Title & Scenario Quick Fill */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Payment Instruction</h1>
          <p className="text-xs text-slate-500 mt-1">
            Submit an Accounts Payable instruction for real-time cryptographic integrity evaluation.
          </p>
        </div>

        {/* Load Demo Scenarios */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadLegitScenario}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition shadow-2xs"
          >
            Scenario 1 (Legit)
          </button>
          <button
            type="button"
            onClick={loadScamScenario}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition shadow-2xs"
          >
            Scenario 2 (Scam)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Form */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <Card title="Payment Instruction Parameters">
              <div className="space-y-4 text-xs">
                {/* Payment ID & Invoice ID */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Payment ID <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={paymentId}
                        onChange={(e) => setPaymentId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden font-mono text-xs"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setPaymentId(generatePaymentId())}
                        title="Generate New ID"
                        className="p-2 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-500"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Invoice ID <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={invoiceId}
                      onChange={(e) => setInvoiceId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden font-mono text-xs"
                      required
                    />
                  </div>
                </div>

                {/* Supplier Dropdown */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Registered Supplier <span className="text-rose-500">*</span>
                  </label>
                  {loadingSuppliers ? (
                    <div className="text-slate-400 py-2">Loading suppliers...</div>
                  ) : (
                    <select
                      value={supplierId}
                      onChange={handleSupplierChange}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden text-xs bg-white cursor-pointer"
                      required
                    >
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (Approved: {s.approved_destination})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Amount & Currency */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Amount <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden text-xs font-mono"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Currency <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden text-xs font-mono uppercase"
                      required
                    />
                  </div>
                </div>

                {/* Requested Destination Account / Email */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Requested Destination (Bank Account or Payout Email) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={requestedDestination}
                    onChange={(e) => setRequestedDestination(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden text-xs font-mono"
                    placeholder="e.g. supplier@business.com"
                    required
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    The deterministic rules engine compares this case-insensitively against the supplier’s vetted record.
                  </p>
                </div>
              </div>
            </Card>

            {/* Advisory AI Section: Raw Invoice Text */}
            <Card
              title={
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <span>Advisory AI: Raw Invoice Parsing</span>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-300 ml-1">
                    AI is advisory only
                  </span>
                </div>
              }
              subtitle="Paste invoice memo or email notice to automatically pre-fill instruction parameters"
              action={
                <button
                  type="button"
                  onClick={handleAiExtract}
                  disabled={isExtracting || !invoiceText.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-semibold text-xs transition shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isExtracting ? 'Extracting...' : 'Pre-fill from invoice text'}</span>
                </button>
              }
            >
              <div className="space-y-3">
                <textarea
                  rows={4}
                  value={invoiceText}
                  onChange={(e) => setInvoiceText(e.target.value)}
                  placeholder="Paste raw invoice text, vendor email body, or wire change notice here..."
                  className="w-full p-3 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />

                {aiNote && (
                  <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg text-purple-900 text-xs flex items-start gap-2">
                    <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                    <span>{aiNote}</span>
                  </div>
                )}

                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                  <span>Prompt-injection isolated. AI extraction is purely advisory and never modifies hold decisions.</span>
                </div>
              </div>
            </Card>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={checkMutation.isPending}
              className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{checkMutation.isPending ? 'Verifying Integrity...' : 'Evaluate Payment Integrity'}</span>
            </button>
          </form>
        </div>

        {/* Right Column: Real-time Integrity Evaluation Result */}
        <div className="space-y-6">
          <Card title="Integrity Evaluation Result" className="sticky top-24">
            {!checkResult ? (
              <div className="text-center py-12 text-slate-400 text-xs flex flex-col items-center gap-2">
                <FileCheck className="w-10 h-10 text-slate-300" />
                <span>Fill parameters and click "Evaluate Payment Integrity" to trigger rules engine.</span>
              </div>
            ) : (
              <div className="space-y-5 animate-fade-in text-xs">
                {/* Big Decision Badge */}
                <div
                  className={`p-5 rounded-xl border text-center ${
                    checkResult.decision === 'ALLOW'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="text-3xl font-black tracking-tight">{checkResult.decision}</div>
                  <div className="mt-1 font-bold tracking-wider uppercase text-[11px]">
                    Status: {checkResult.integrity_status}
                  </div>
                  <p className="mt-2 text-xs opacity-90 leading-relaxed">
                    {checkResult.decision === 'ALLOW'
                      ? 'Instruction matches verified supplier credentials. Cleared for disbursement.'
                      : 'Security flags detected. Payment disbursement is BLOCKED until verified.'}
                  </p>
                </div>

                {/* Risk Flags & Reasons */}
                {checkResult.risk_flags.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold text-slate-800">Triggered Risk Flags:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {checkResult.risk_flags.map((flag) => (
                        <StatusBadge key={flag} status={flag} size="sm" />
                      ))}
                    </div>
                  </div>
                )}

                {checkResult.reasons.length > 0 && (
                  <div className="space-y-1.5 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div className="font-bold text-slate-700">Audit Reasons:</div>
                    <ul className="list-disc list-inside space-y-1 text-slate-600">
                      {checkResult.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Cryptographic Hash Seal */}
                <div className="space-y-1">
                  <div className="font-bold text-slate-700 flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-brand-600" />
                    <span>Cryptographic Seal (SHA-256):</span>
                  </div>
                  <div className="p-2 bg-slate-900 text-brand-300 rounded font-mono text-[10px] break-all select-all">
                    {checkResult.integrity_hash}
                  </div>
                </div>

                {/* Link to Hold Detail if held */}
                {checkResult.hold_id && (
                  <Link
                    to={`/holds/${checkResult.hold_id}`}
                    className="block w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-center transition shadow-xs text-xs"
                  >
                    Open Hold Investigation #{checkResult.hold_id} &rarr;
                  </Link>
                )}

                {/* Link to Payment Journey */}
                <Link
                  to={`/journey?payment_id=${encodeURIComponent(checkResult.payment_id)}`}
                  className="block w-full py-2 px-4 border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold rounded-lg text-center transition text-xs"
                >
                  View Payment Journey Timeline &rarr;
                </Link>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

