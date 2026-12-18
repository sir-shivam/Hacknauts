import { useCallback, useEffect, useState } from 'react';
import { Check, MapPin, Sparkles, Undo2, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { EmptyState, FeedbackBanner, LoadingState } from '../components/FeedbackBanner.jsx';
import { PaginationBar } from '../components/PaginationBar.jsx';
import { StatusBadge } from '../components/StatusBadges.jsx';
import { ALLOCATION_STATUS, ITEM_TYPES, USER_ROLES } from '../constants/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFeedback } from '../hooks/useFeedback.js';
import { api, withIdempotencyKey } from '../services/api.js';

export function AllocationsPage() {
  const { user } = useAuth();
  const { error, success, showError, showSuccess, clear } = useFeedback();

  const [allocations, setAllocations] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [itemFilter, setItemFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [dialog, setDialog] = useState({ open: false, type: null, alloc: null });

  const canManage = [USER_ROLES.ADMIN, USER_ROLES.COORDINATOR].includes(user.role);

  const loadAllocations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/allocations', {
        params: {
          page,
          limit: 15,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(itemFilter ? { itemType: itemFilter } : {})
        }
      });
      setAllocations(res.data.data.allocations || []);
      setPagination(res.data.pagination || null);
    } catch (err) {
      showError(err, 'Failed to load allocations.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, itemFilter, showError]);

  useEffect(() => {
    loadAllocations();
  }, [loadAllocations]);

  const handlePropose = async () => {
    clear();
    setSubmitting(true);
    try {
      const res = await api.post('/allocations/propose', itemFilter ? { itemType: itemFilter } : {});
      const { summary } = res.data.data;
      showSuccess(
        `Generated ${summary.totalAllocations} deterministic proposal(s) covering ${summary.totalQuantity} units (inventory NOT reserved yet).`
      );
      setStatusFilter(ALLOCATION_STATUS.PROPOSED);
      setPage(1);
      await loadAllocations();
    } catch (err) {
      showError(err, 'Could not generate proposals.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAction = async (reason) => {
    const { type, alloc } = dialog;
    if (!alloc) return;
    clear();
    setSubmitting(true);
    try {
      if (type === 'approve') {
        await api.post(`/allocations/${alloc._id}/approve`, {}, withIdempotencyKey());
        showSuccess(
          `Approved ${alloc.quantity} ${alloc.itemType} (${alloc.centreId} → ${alloc.shelterId}). Stock atomically reserved & delivery created.`
        );
      } else if (type === 'reject') {
        await api.post(`/allocations/${alloc._id}/reject`, { reason });
        showSuccess('Proposed allocation rejected.');
      } else if (type === 'release') {
        await api.post(`/allocations/${alloc._id}/release`, { reason });
        showSuccess('Reserved stock released back to available inventory.');
      }
      setDialog({ open: false, type: null, alloc: null });
      await loadAllocations();
    } catch (err) {
      showError(err, 'Allocation action failed.');
      await loadAllocations();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Explainable Allocation Engine</h1>
          <p className="mt-1 text-sm text-slate-500">
            Proposals are deterministic & explainable (`GREEDY_URGENCY_DISTANCE_V1`). Stock moves
            only upon explicit atomic approval.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={submitting}
            onClick={handlePropose}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-sky-400" />
            <span>{submitting ? 'Generating...' : 'Generate Allocation Proposals'}</span>
          </button>
        )}
      </div>

      <FeedbackBanner error={error} success={success} onDismiss={clear} />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="">All Statuses</option>
          {Object.values(ALLOCATION_STATUS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={itemFilter}
          onChange={(e) => {
            setItemFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="">All Item Types</option>
          {Object.values(ITEM_TYPES).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <LoadingState />
        ) : allocations.length === 0 ? (
          <EmptyState
            title="No allocations match your filter"
            description="Generate greedy allocation proposals to match available stock against active shelter needs."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {allocations.map((alloc) => (
              <div
                key={alloc._id}
                className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                      Priority #{alloc.priorityRank}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {alloc.centreId} → {alloc.shelterId}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                      {alloc.quantity} {alloc.itemType}
                    </span>
                    <StatusBadge status={alloc.status} />
                    {alloc.distanceKm !== null && alloc.distanceKm !== undefined && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5" />
                        {alloc.distanceKm} km
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{alloc.reason}</p>
                  {alloc.releaseReason && (
                    <p className="text-[11px] text-rose-600">Release reason: {alloc.releaseReason}</p>
                  )}
                </div>

                {canManage && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {alloc.status === ALLOCATION_STATUS.PROPOSED && (
                      <>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setDialog({ open: true, type: 'approve', alloc })}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve & Reserve
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setDialog({ open: true, type: 'reject', alloc })}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {alloc.status === ALLOCATION_STATUS.RESERVED && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setDialog({ open: true, type: 'release', alloc })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Undo2 className="h-3.5 w-3.5" /> Release Reservation
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      <ConfirmDialog
        open={dialog.open}
        title={
          dialog.type === 'approve'
            ? 'Approve Allocation & Atomically Reserve Stock'
            : dialog.type === 'reject'
              ? 'Reject Proposed Allocation'
              : 'Release Reserved Allocation'
        }
        description={
          dialog.type === 'approve'
            ? `Reserve ${dialog.alloc?.quantity} ${dialog.alloc?.itemType} at ${dialog.alloc?.centreId} for ${dialog.alloc?.shelterId} and publish an AVAILABLE delivery job?`
            : dialog.type === 'reject'
              ? 'Rejecting marks this proposal RELEASED without changing inventory.'
              : 'Releasing returns pre-pickup reserved inventory to available stock and cancels the linked delivery.'
        }
        confirmLabel={
          dialog.type === 'approve'
            ? 'Approve & Reserve'
            : dialog.type === 'reject'
              ? 'Reject Proposal'
              : 'Release Stock'
        }
        tone={dialog.type === 'approve' ? 'primary' : 'danger'}
        requireReason={dialog.type === 'reject' || dialog.type === 'release'}
        defaultReason={
          dialog.type === 'reject' ? 'Coordinator declined proposal' : 'Manual release before pickup'
        }
        submitting={submitting}
        onConfirm={handleConfirmAction}
        onCancel={() => setDialog({ open: false, type: null, alloc: null })}
      />
    </div>
  );
}
