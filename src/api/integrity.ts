import { apiClient } from './client';
import {
  AuditEventItem,
  DestinationHistoryItem,
  HoldActionResponse,
  HoldDetail,
  HoldExplanationResult,
  HoldStatus,
  HoldSummary,
  InstructionCheckInput,
  InstructionCheckResult,
  InvoiceExtractionResult,
  PaymentIntegrityStatus,
  Supplier,
  SupplierCreateInput,
  VerificationRequestResult,
} from '../types';

export const integrityApi = {
  // 1. Evaluate Instruction
  checkInstruction: (data: InstructionCheckInput): Promise<InstructionCheckResult> => {
    return apiClient<InstructionCheckResult>('/api/v1/integrity/instructions/check', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // 2. Extract Instruction from invoice text (Advisory AI)
  extractInstruction: (invoice_text: string): Promise<InvoiceExtractionResult> => {
    return apiClient<InvoiceExtractionResult>('/api/v1/integrity/instructions/extract', {
      method: 'POST',
      body: JSON.stringify({ invoice_text }),
    });
  },

  // 3. Payment Integrity Status & Tamper Check
  getIntegrityStatus: (payment_id: string): Promise<PaymentIntegrityStatus> => {
    return apiClient<PaymentIntegrityStatus>(`/api/v1/integrity/payments/${encodeURIComponent(payment_id)}/integrity-status`);
  },

  // 4. Suppliers
  getSuppliers: (): Promise<Supplier[]> => {
    return apiClient<Supplier[]>('/api/v1/integrity/suppliers');
  },

  getSupplier: (id: number): Promise<Supplier> => {
    return apiClient<Supplier>(`/api/v1/integrity/suppliers/${id}`);
  },

  createSupplier: (data: SupplierCreateInput): Promise<Supplier> => {
    return apiClient<Supplier>('/api/v1/integrity/suppliers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getSupplierDestinationHistory: (id: number): Promise<DestinationHistoryItem[]> => {
    return apiClient<DestinationHistoryItem[]>(`/api/v1/integrity/suppliers/${id}/destination-history`);
  },

  // 5. Holds Management
  getHolds: (status?: HoldStatus): Promise<HoldSummary[]> => {
    return apiClient<HoldSummary[]>('/api/v1/integrity/holds', {
      params: status ? { status } : undefined,
    });
  },

  getHoldDetail: (id: number): Promise<HoldDetail> => {
    return apiClient<HoldDetail>(`/api/v1/integrity/holds/${id}`);
  },

  getHoldExplanation: (id: number): Promise<HoldExplanationResult> => {
    return apiClient<HoldExplanationResult>(`/api/v1/integrity/holds/${id}/explanation`);
  },

  requestVerification: (id: number, channel: string): Promise<VerificationRequestResult> => {
    return apiClient<VerificationRequestResult>(`/api/v1/integrity/holds/${id}/verification-request`, {
      method: 'POST',
      body: JSON.stringify({ channel }),
    });
  },

  approveHold: (id: number, channel: string, notes: string): Promise<HoldActionResponse> => {
    return apiClient<HoldActionResponse>(`/api/v1/integrity/holds/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ channel, notes }),
    });
  },

  rejectHold: (id: number, notes: string): Promise<HoldActionResponse> => {
    return apiClient<HoldActionResponse>(`/api/v1/integrity/holds/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  // 6. Audit Trail
  getAuditLogs: (payment_id?: string): Promise<AuditEventItem[]> => {
    return apiClient<AuditEventItem[]>('/api/v1/integrity/audit', {
      params: payment_id ? { payment_id } : undefined,
    });
  },

  // 7. Demo Data Reset (Dev Stub)
  resetDemoData: (): Promise<{ status: string; message: string; suppliers_seeded: number }> => {
    return apiClient('/api/v1/dev/reset', {
      method: 'POST',
    });
  },
};

