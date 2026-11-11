import { MockRecoveryItem } from '../types';

export const MOCK_RECOVERY_DATA: Record<string, MockRecoveryItem> = {
  'PAY-DEMO-SCENARIO-1': {
    payment_id: 'PAY-DEMO-SCENARIO-1',
    status: 'RECOVERED',
    recovered_amount: 1500.0,
    currency: 'USD',
    initiated_at: new Date(Date.now() - 3600000).toISOString(),
    paypal_case_id: 'PP-DISPUTE-883921',
    notes: 'Payment execution succeeded via PayPal Payouts API. Reconciled cleanly in ERP ledger.',
  },
  'PAY-DEMO-SCENARIO-2': {
    payment_id: 'PAY-DEMO-SCENARIO-2',
    status: 'RECOVERED',
    recovered_amount: 5000.0,
    currency: 'USD',
    initiated_at: new Date(Date.now() - 1800000).toISOString(),
    paypal_case_id: 'PP-RECOVERY-772910',
    notes: 'After verified approval and destination update, PayPal payout executed. Funds released with automated ledger entry.',
  },
};

export function getMockRecoveryInfo(paymentId: string): MockRecoveryItem | null {
  const isEnabled = import.meta.env.VITE_USE_MOCK_RECOVERY === 'true' || import.meta.env.VITE_USE_MOCK_RECOVERY === true;
  if (!isEnabled) return null;

  if (MOCK_RECOVERY_DATA[paymentId]) {
    return MOCK_RECOVERY_DATA[paymentId];
  }

  // Provide synthetic mock recovery record for demo viewing
  return {
    payment_id: paymentId,
    status: 'RECOVERED',
    recovered_amount: 1250.0,
    currency: 'USD',
    initiated_at: new Date(Date.now() - 900000).toISOString(),
    paypal_case_id: `PP-REC-${paymentId.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || '99281'}`,
    notes: '[MOCK DATA] Disbursed via PayPal Payouts API following verified Integrity clearance.',
  };
}

