import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserProvider } from './context/UserContext';
import { ToastProvider } from './context/ToastContext';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { NewInstructionPage } from './pages/NewInstructionPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { HoldsPage } from './pages/HoldsPage';
import { HoldDetailPage } from './pages/HoldDetailPage';
import { PaymentJourneyPage } from './pages/PaymentJourneyPage';
import { RecoveryPlaceholderPage } from './pages/RecoveryPlaceholderPage';
import { AuditLogPage } from './pages/AuditLogPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5000,
    },
  },
});

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <UserProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<AppLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="instructions/new" element={<NewInstructionPage />} />
                <Route path="suppliers" element={<SuppliersPage />} />
                <Route path="holds" element={<HoldsPage />} />
                <Route path="holds/:id" element={<HoldDetailPage />} />
                <Route path="journey" element={<PaymentJourneyPage />} />
                <Route path="recovery" element={<RecoveryPlaceholderPage />} />
                <Route path="audit" element={<AuditLogPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </UserProvider>
    </QueryClientProvider>
  );
};

export default App;

