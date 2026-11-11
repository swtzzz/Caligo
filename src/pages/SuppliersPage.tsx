import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, History, Clock, User, CheckCircle2, Search } from 'lucide-react';
import { integrityApi } from '../api/integrity';
import { Supplier, DestinationHistoryItem } from '../types';
import { Card } from '../components/common/Card';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../context/ToastContext';

export const SuppliersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();

  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Add Supplier Form State
  const [newName, setNewName] = useState('');
  const [newDestination, setNewDestination] = useState('');

  // Fetch Suppliers
  const { data: suppliers = [], isLoading } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => integrityApi.getSuppliers(),
  });

  // Fetch Destination History when a supplier is selected
  const { data: history = [], isLoading: loadingHistory } = useQuery({
    queryKey: ['supplier-history', selectedSupplier?.id],
    queryFn: () => integrityApi.getSupplierDestinationHistory(selectedSupplier!.id),
    enabled: !!selectedSupplier,
  });

  // Add Supplier Mutation
  const addMutation = useMutation({
    mutationFn: (data: { name: string; approved_destination: string }) =>
      integrityApi.createSupplier(data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      showSuccess(`Supplier "${created.name}" registered successfully.`);
      setShowAddModal(false);
      setNewName('');
      setNewDestination('');
    },
    onError: (err: any) => {
      showError(err.message || 'Failed to register supplier.');
    },
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return showError('Supplier name is required.');
    if (!newDestination.trim()) return showError('Approved destination is required.');

    addMutation.mutate({
      name: newName.trim(),
      approved_destination: newDestination.trim(),
    });
  };

  const filteredSuppliers = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.approved_destination.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Registered Suppliers</h1>
          <p className="text-xs text-slate-500 mt-1">
            Master records of authorized corporate suppliers and their cryptographically vetted payment destinations.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-lg text-xs shadow-xs transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Supplier</span>
        </button>
      </div>

      {/* Main Grid: Suppliers Table + History Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Suppliers List */}
        <div className="lg:col-span-2 space-y-4">
          {/* Search bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by supplier name or destination account..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
            />
          </div>

          <Card bodyClassName="p-0">
            {isLoading ? (
              <LoadingSpinner label="Loading suppliers..." />
            ) : filteredSuppliers.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No suppliers found"
                description={searchTerm ? 'No suppliers match your search filter.' : 'Register your first vendor to begin.'}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4">ID</th>
                      <th className="py-3 px-4">Company Name</th>
                      <th className="py-3 px-4">Approved Destination</th>
                      <th className="py-3 px-4">Created</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSuppliers.map((supplier) => {
                      const isSelected = selectedSupplier?.id === supplier.id;
                      return (
                        <tr
                          key={supplier.id}
                          className={`hover:bg-slate-50/80 transition cursor-pointer ${
                            isSelected ? 'bg-brand-50/60 font-medium' : ''
                          }`}
                          onClick={() => setSelectedSupplier(supplier)}
                        >
                          <td className="py-3 px-4 text-slate-400 font-mono">#{supplier.id}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{supplier.name}</td>
                          <td className="py-3 px-4 font-mono text-slate-600">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-100">
                              {supplier.approved_destination}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            {new Date(supplier.created_at).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSupplier(supplier);
                              }}
                              className="text-brand-600 hover:text-brand-800 font-semibold text-xs inline-flex items-center gap-1"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>History</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Right 1 Col: Destination Change History Panel */}
        <div>
          <Card
            title={
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-brand-600" />
                <span>Destination Audit Trail</span>
              </div>
            }
            subtitle={
              selectedSupplier
                ? `History for ${selectedSupplier.name} (#${selectedSupplier.id})`
                : 'Select a supplier on the left to inspect historical routing changes'
            }
          >
            {!selectedSupplier ? (
              <div className="text-center py-10 text-xs text-slate-400">
                Click any supplier in the table to view its verified payout destination changes.
              </div>
            ) : loadingHistory ? (
              <LoadingSpinner label="Loading destination history..." />
            ) : history.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                No destination changes recorded for this supplier.
              </div>
            ) : (
              <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                {history.map((item, idx) => (
                  <div key={item.id} className="relative text-xs">
                    {/* Timeline dot */}
                    <div
                      className={`absolute -left-6 top-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                        idx === 0 ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-slate-300'
                      }`}
                    />
                    <div className="font-mono text-slate-900 font-bold bg-slate-50 p-2 rounded border border-slate-200 break-all">
                      {item.destination}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3" />
                        <span>By {item.approved_by}</span>
                      </span>
                      <span>{new Date(item.changed_at).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Add Supplier Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-scale-up space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">Register Master Supplier</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Company / Vendor Legal Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Apex Industrial Solutions Inc."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Vetted Approved Payout Destination <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={newDestination}
                  onChange={(e) => setNewDestination(e.target.value)}
                  placeholder="e.g. finance@apexsolutions.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-hidden font-mono"
                  required
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  This destination is stored as the ground-truth reference for all future payments.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addMutation.isPending}
                  className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold shadow-xs disabled:opacity-50"
                >
                  {addMutation.isPending ? 'Registering...' : 'Register Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

