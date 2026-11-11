// ==========================================
// User & Auth Types
// ==========================================
export type Role = 'requester' | 'verifier' | 'admin';

export interface DemoUser {
  id: string;
  name: string;
  role: Role;
  description: string;
}

export const DEMO_USERS: DemoUser[] = [
  { id: 'alice', name: 'Alice (Requester)', role: 'requester', description: 'AP Analyst - Can submit instructions & view records' },
  { id: 'bob', name: 'Bob (Verifier)', role: 'verifier', description: 'Compliance Officer - Can verify & resolve holds' },
  { id: 'admin', name: 'Admin (System)', role: 'admin', description: 'Full access to all integrity features' },
];

// ==========================================
// Enums
// ==========================================
export type Decision = 'ALLOW' | 'HOLD';
export type IntegrityStatus = 'PENDING_CHECK' | 'APPROVED' | 'BLOCKED';
export type HoldStatus = 'OPEN' | 'APPROVED' | 'REJECTED';

// ==========================================
// Error Types
// ==========================================
export interface ApiErrorPayload {
  error: string;
  message: string;
}

export class ApiError extends Error {
  statusCode: number;
  errorCode: string;

  constructor(statusCode: number, errorCode: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

// ==========================================
// Suppliers
// ==========================================
export interface Supplier {
  id: number;
  name: string;
  approved_destination: string;
  created_at: string;
}

export interface SupplierCreateInput {
  name: string;
  approved_destination: string;
}

export interface DestinationHistoryItem {
  id: number;
  supplier_id: number;
  destination: string;
  approved_by: string;
  changed_at: string;
}

// ==========================================
// Instruction Check
// ==========================================
export interface InstructionCheckInput {
  payment_id: string;
  invoice_id: string;
  supplier_id: number;
  amount: number | string;
  currency: string;
  requested_destination: string;
  invoice_text?: string;
}

export interface InstructionCheckResult {
  payment_id: string;
  decision: Decision;
  integrity_status: IntegrityStatus;
  risk_flags: string[];
  reasons: string[];
  hold_id: number | null;
  integrity_hash: string;
}

// ==========================================
// Invoice Extraction
// ==========================================
export interface ExtractedFields {
  supplier_name: string | null;
  invoice_id: string | null;
  amount: number | null;
  currency: string | null;
  payment_destination: string | null;
  due_date: string | null;
  urgency_phrases: string[];
  bank_change_wording: string | null;
}

export interface InvoiceExtractionResult {
  success: boolean;
  data: ExtractedFields | null;
  error: string | null;
}

// ==========================================
// Holds
// ==========================================
export interface VerificationRecord {
  id: number;
  hold_id: number;
  verifier: string;
  channel: string;
  notes: string;
  created_at: string;
}

export interface HoldSummary {
  id: number;
  instruction_id: number;
  status: HoldStatus;
  reason: string;
  risk_flags: string[];
  created_by: string;
  resolved_by: string | null;
  resolved_at: string | null;
}

export interface HoldDetail {
  id: number;
  instruction_id: number;
  payment_id: string;
  status: HoldStatus;
  reason: string;
  risk_flags: string[];
  old_destination: string | null;
  requested_destination: string;
  ai_explanation?: string | null;
  created_by: string;
  resolved_by: string | null;
  resolved_at: string | null;
  verifications: VerificationRecord[];
}

export interface HoldExplanationResult {
  hold_id: number;
  explanation: string;
  cached: boolean;
}

export interface VerificationRequestResult {
  hold_id: number;
  channel: string;
  checklist: string[];
  source: 'ai' | 'fallback';
  created_at: string;
}

export interface HoldActionResponse {
  hold_id: number;
  status: HoldStatus;
  resolved_by: string;
  resolved_at: string;
  notes: string;
  integrity_status: IntegrityStatus;
}

// ==========================================
// Payment Integrity Status
// ==========================================
export interface PaymentIntegrityStatus {
  payment_id: string;
  decision: Decision;
  integrity_status: IntegrityStatus;
  hold_id: number | null;
  integrity_hash: string;
}

// ==========================================
// Audit Logs
// ==========================================
export interface AuditEventItem {
  id: number;
  payment_id: string;
  event_type: string;
  actor: string;
  details: Record<string, any>;
  created_at: string;
}

// ==========================================
// Recovery (Mock Teammate Module & Dev Stubs)
// ==========================================
export interface MockRecoveryItem {
  payment_id: string;
  status: 'PENDING' | 'RECOVERING' | 'RECOVERED' | 'DISPUTED';
  recovered_amount: number;
  currency: string;
  initiated_at: string;
  paypal_case_id: string;
  notes: string;
}

export interface RecoveryEventItem {
  event_id: string;
  payment_id: string;
  event_type: string;
  status: string;
  paypal_reference: string;
  amount: number;
  currency: string;
  timestamp: string;
  notes: string;
}

export interface ExecutePaymentResult {
  payment_id: string;
  payment_status: string;
  paypal_transaction_id: string;
  executed_at: string;
  message: string;
}

