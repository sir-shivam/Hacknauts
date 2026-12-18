import { useCallback, useEffect, useState } from 'react';
import { ClipboardPlus, Edit3, RefreshCw } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { EmptyState, FeedbackBanner, LoadingState } from '../components/FeedbackBanner.jsx';
import { PaginationBar } from '../components/PaginationBar.jsx';
import { StatusBadge, UrgencyBadge } from '../components/StatusBadges.jsx';
import { ITEM_TYPES, URGENCY_LEVELS, USER_ROLES } from '../constants/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFeedback } from '../hooks/useFeedback.js';
import { api } from '../services/api.js';

export function RequirementsPage() {
  const { user } = useAuth();
  const { error, success, showError, showSuccess, clear } = useFeedback();

  const [requirements, setRequirements] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reconcileSummary, setReconcileSummary] = useState(null);

  const [editingReq, setEditingReq] = useState(null);
  const [editForm, setEditForm] = useState({ requestedQuantity: '', urgency: '' });
  const [cancelTarget, setCancelTarget] = useState(null);

  const [form, setForm] = useState({
    shelterId: user.assignedShelterId || 'S001',
    itemType: ITEM_TYPES.BLANKET,
    requestedQuantity: 100,
    urgency: URGENCY_LEVELS.CRITICAL,
    notes: ''
  });

  const canCreate = [USER_ROLES.ADMIN, USER_ROLES.SHELTER].includes(user.role);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [reqRes, shRes] = await Promise.all([
        api.get('/requirements', { params: { page, limit: 15 } }),
        api.get('/shelters', { params: { limit: 50 } })
      ]);
      setRequirements(reqRes.data.data.requirements || []);
      setPagination(reqRes.data.pagination || null);
      const loadedShelters = shRes.data.data.shelters || [];
      setShelters(loadedShelters);
      if (user.role === USER_ROLES.SHELTER && user.assignedShelterId) {
        setForm((prev) => ({ ...prev, shelterId: user.assignedShelterId }));
      }
    } catch (err) {
      showError(err, 'Could not load shelter requirements.');
    } finally {
      setLoading(false);
    }
  }, [page, user.role, user.assignedShelterId, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    clear();
    setReconcileSummary(null);
    setSubmitting(true);
    try {
      await api.post('/requirements', {
        ...form,
        requestedQuantity: Number(form.requestedQuantity)
      });
      showSuccess('Shelter requirement submitted.');
      setForm((prev) => ({ ...prev, notes: '' }));
      await loadData();
    } catch (err) {
      showError(err, 'Could not create requirement.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (reqDoc) => {
    setEditingReq(reqDoc);
    setEditForm({
      requestedQuantity: reqDoc.requestedQuantity,
      urgency: reqDoc.urgency
    });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    clear();
    setSubmitting(true);
    try {
      const res = await api.patch(`/requirements/${editingReq._id}`, {
        requestedQuantity: Number(editForm.requestedQuantity),
        urgency: editForm.urgency
      });
      const result = res.data.data;
      setReconcileSummary(result);
      showSuccess(
        `Requirement updated. Reconciliation status: ${result.reconciliationStatus}. Released reserved: ${result.releasedReservedQuantity}.`
      );
      setEditingReq(null);
      await loadData();
    } catch (err) {
      showError(err, 'Failed to update requirement.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualReconcile = async (id) => {
    clear();
    setSubmitting(true);
    try {
      const res = await api.post(`/requirements/${id}/reconcile`);
      setReconcileSummary(res.data.data);
      showSuccess(`Reconciliation completed (${res.data.data.reconciliationStatus}).`);
      await loadData();
    } catch (err) {
      showError(err, 'Reconciliation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelReq = async (reason) => {
    if (!cancelTarget) return;
    clear();
    setSubmitting(true);
    try {
      await api.post(`/requirements/${cancelTarget._id}/cancel`, { reason });
      showSuccess('Requirement cancelled and eligible pre-pickup reservations released.');
      setCancelTarget(null);
      await loadData();
    } catch (err) {
      showError(err, 'Could not cancel requirement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shelter Requirements & Reconciliation</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sorted by urgency (Critical → Low). Reducing a requirement automatically releases unpicked
          stock while protecting in-transit deliveries.
        </p>
      </div>

      <FeedbackBanner error={error} success={success} onDismiss={clear} />

      {reconcileSummary && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900">
          <div className="font-semibold">Latest Reconciliation Outcome</div>
          <div className="mt-1 flex flex-wrap gap-4">
            <span>
              Status: <strong>{reconcileSummary.reconciliationStatus}</strong>
            </span>
            <span>
              Proposed Released: <strong>{reconcileSummary.releasedProposedQuantity}</strong>
            </span>
            <span>
              Reserved Released: <strong>{reconcileSummary.releasedReservedQuantity}</strong>
            </span>
            <span>
              Protected In-Transit: <strong>{reconcileSummary.protectedInTransitQuantity}</strong>
            </span>
            <span>
              Already Fulfilled Excess: <strong>{reconcileSummary.alreadyFulfilledExcess}</strong>
            </span>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {canCreate && (
          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ClipboardPlus className="h-4 w-4 text-sky-600" />
              <span>Submit Requirement</span>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Shelter</label>
                <select
                  disabled={user.role === USER_ROLES.SHELTER}
                  value={form.shelterId}
                  onChange={(e) => setForm({ ...form, shelterId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  {shelters.map((s) => (
                    <option key={s.shelterId} value={s.shelterId}>
                      {s.shelterId} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Item</label>
                  <select
                    value={form.itemType}
                    onChange={(e) => setForm({ ...form, itemType: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.values(ITEM_TYPES).map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.requestedQuantity}
                    onChange={(e) => setForm({ ...form, requestedQuantity: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Urgency</label>
                <select
                  value={form.urgency}
                  onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.values(URGENCY_LEVELS).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional emergency context"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Create Requirement'}
              </button>
            </div>
          </form>
        )}

        <div className={canCreate ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Active & Historical Requirements</h2>
            </div>
            {loading ? (
              <LoadingState />
            ) : requirements.length === 0 ? (
              <EmptyState title="No requirements found" description="Create a shelter requirement to start." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Shelter / Item</th>
                      <th className="px-4 py-3 font-semibold">Urgency</th>
                      <th className="px-4 py-3 font-semibold">Quantities (Req / Alloc / Ful / Rem)</th>
                      <th className="px-4 py-3 font-semibold">Status & Reconcile</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requirements.map((r) => (
                      <tr key={r._id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {r.shelterId} · {r.itemType}
                          </div>
                          {r.notes && <div className="text-[11px] text-slate-500">{r.notes}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <UrgencyBadge urgency={r.urgency} />
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          Req: <strong>{r.requestedQuantity}</strong> · Alloc:{' '}
                          <strong className="text-sky-700">{r.allocatedQuantity}</strong> · Ful:{' '}
                          <strong className="text-emerald-700">{r.fulfilledQuantity}</strong> · Rem:{' '}
                          <strong className="text-rose-700">{r.remainingDemand}</strong>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge status={r.status} />
                            <StatusBadge status={r.reconciliationStatus} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {canCreate && (
                              <button
                                type="button"
                                onClick={() => openEdit(r)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Edit3 className="h-3 w-3" /> Edit / Reduce
                              </button>
                            )}
                            {[USER_ROLES.ADMIN, USER_ROLES.COORDINATOR].includes(user.role) && (
                              <button
                                type="button"
                                onClick={() => handleManualReconcile(r._id)}
                                className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 font-medium text-sky-800 hover:bg-sky-100"
                              >
                                <RefreshCw className="h-3 w-3" /> Reconcile
                              </button>
                            )}
                            {user.role === USER_ROLES.ADMIN && (
                              <button
                                type="button"
                                onClick={() => setCancelTarget(r)}
                                className="rounded border border-rose-200 bg-rose-50 px-2 py-1 font-medium text-rose-700 hover:bg-rose-100"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <PaginationBar pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      </div>

      {editingReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleUpdate}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Update {editingReq.shelterId} · {editingReq.itemType}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Current allocated: {editingReq.allocatedQuantity}, fulfilled:{' '}
              {editingReq.fulfilledQuantity}. Reducing below committed quantity triggers automatic
              reconciliation.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Requested Quantity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editForm.requestedQuantity}
                  onChange={(e) => setEditForm({ ...editForm, requestedQuantity: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Urgency</label>
                <select
                  value={editForm.urgency}
                  onChange={(e) => setEditForm({ ...editForm, urgency: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.values(URGENCY_LEVELS).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingReq(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Updating...' : 'Save & Reconcile'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Shelter Requirement"
        description="This cancels the requirement and releases only unpicked pre-pickup allocations. Deliveries already picked up or in transit will block cancellation."
        confirmLabel="Cancel Requirement"
        tone="danger"
        requireReason
        defaultReason="Requirement no longer needed"
        submitting={submitting}
        onConfirm={handleCancelReq}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
