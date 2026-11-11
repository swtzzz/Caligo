/**
 * Integration Client for Downstream Payment Execution & Recovery.
 * ==============================================================================
 * Teammate Integration Point:
 * When teammate's real Payment Recovery module and PayPal adapter are implemented,
 * this single file is the only frontend file that needs to be updated with the
 * real endpoints!
 * ==============================================================================
 */

import { apiClient } from './client';
import { getMockRecoveryInfo } from '../mocks/recovery';
import { ExecutePaymentResult, RecoveryEventItem } from '../types';

/**
 * Executes payment disbursement via the dev stub (or teammate's real PayPal adapter).
 * Enforces pre-payment integrity: will fail with HTTP 409 if integrity status is not APPROVED.
 */
export async function executePayment(payment_id: string): Promise<ExecutePaymentResult> {
  return apiClient<ExecutePaymentResult>(`/api/v1/dev/payments/${encodeURIComponent(payment_id)}/execute`, {
    method: 'POST',
  });
}

/**
 * Retrieves downstream recovery and ledger reconciliation events for a payment.
 *
 * Configured via `VITE_USE_MOCK_RECOVERY`:
 * - If `VITE_USE_MOCK_RECOVERY=false`: fetches live events from `/api/v1/dev/payments/:id/recovery-events`
 *   (or teammate's real recovery endpoint).
 * - If `VITE_USE_MOCK_RECOVERY=true` (default): returns canned mock data from `src/mocks/recovery.ts`.
 */
export async function getRecoveryEvents(payment_id: string): Promise<RecoveryEventItem[]> {
  const useMock = import.meta.env.VITE_USE_MOCK_RECOVERY === 'true' || import.meta.env.VITE_USE_MOCK_RECOVERY === true;

  if (useMock) {
    const mockItem = getMockRecoveryInfo(payment_id);
    if (!mockItem) return [];

    return [
      {
        event_id: `MOCK-EVT-01-${payment_id.slice(-6)}`,
        payment_id: payment_id,
        event_type: 'PAYOUT_DISBURSED',
        status: mockItem.status,
        paypal_reference: mockItem.paypal_case_id,
        amount: mockItem.recovered_amount,
        currency: mockItem.currency,
        timestamp: mockItem.initiated_at,
        notes: mockItem.notes,
      },
      {
        event_id: `MOCK-EVT-02-${payment_id.slice(-6)}`,
        payment_id: payment_id,
        event_type: 'RECONCILIATION_VERIFIED',
        status: 'SETTLED',
        paypal_reference: 'PP-REC-LEDGER-001',
        amount: mockItem.recovered_amount,
        currency: mockItem.currency,
        timestamp: mockItem.initiated_at,
        notes: 'Ledger reconciled cleanly via simulated PayPal webhook.',
      },
    ];
  }

  // Live polling mode: read from backend dev stub or teammate's endpoint
  return apiClient<RecoveryEventItem[]>(`/api/v1/dev/payments/${encodeURIComponent(payment_id)}/recovery-events`);
}
