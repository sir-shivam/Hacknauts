import { useCallback, useEffect, useState } from 'react';
import { Camera, CheckCircle2, Hand, PackageCheck, Truck, XCircle } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { EmptyState, FeedbackBanner, LoadingState } from '../components/FeedbackBanner.jsx';
import { PaginationBar } from '../components/PaginationBar.jsx';
import { StatusBadge } from '../components/StatusBadges.jsx';
import { DELIVERY_STATUS, USER_ROLES } from '../constants/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFeedback } from '../hooks/useFeedback.js';
import { api, withIdempotencyKey } from '../services/api.js';

const LIFECYCLE_STEPS = [
  DELIVERY_STATUS.AVAILABLE,
  DELIVERY_STATUS.ASSIGNED,
  DELIVERY_STATUS.PICKED_UP,
  DELIVERY_STATUS.IN_TRANSIT,
  DELIVERY_STATUS.DELIVERED
];

function DeliveryStepper({ status }) {
  if (status === DELIVERY_STATUS.CANCELLED) {
    return (
      <div className="text-xs font-medium text-rose-600">
        Delivery cancelled prior to pickup (stock returned to available inventory).
      </div>
    );
  }
  const activeIdx = LIFECYCLE_STEPS.indexOf(status);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      {LIFECYCLE_STEPS.map((step, idx) => {
        const done = idx <= activeIdx;
        return (
          <div key={step} className="flex items-center gap-1.5">
            <span
              className={`rounded px-2 py-0.5 font-medium ${
                done ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-400'
              }`}
            >
              {step.replace('_', ' ')}
            </span>
            {idx < LIFECYCLE_STEPS.length - 1 && <span className="text-slate-300">→</span>}
          </div>
        );
      })}
    </div>
  );
}

export function DeliveriesPage() {
  const { user } = useAuth();
  const { error, success, showError, showSuccess, clear } = useFeedback();

  const [deliveries, setDeliveries] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [proofKeys, setProofKeys] = useState({});
  const [dialog, setDialog] = useState({ open: false, type: null, delivery: null });

  const loadDeliveries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/deliveries', {
        params: {
          page,
          limit: 15,
          ...(statusFilter ? { status: statusFilter } : {})
        }
      });
      setDeliveries(res.data.data.deliveries || []);
      setPagination(res.data.pagination || null);
    } catch (err) {
      showError(err, 'Failed to load deliveries.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, showError]);

  useEffect(() => {
    loadDeliveries();
  }, [loadDeliveries]);

  const handleClaim = async (delivery) => {
    clear();
    setSubmitting(true);
    try {
      await api.post(`/deliveries/${delivery._id}/claim`, {}, withIdempotencyKey());
      showSuccess(`Claimed delivery: ${delivery.quantity} ${delivery.itemType} (${delivery.centreId} → ${delivery.shelterId}).`);
      await loadDeliveries();
    } catch (err) {
      showError(err, 'Could not claim delivery.');
      await loadDeliveries();
    } finally {
      setSubmitting(false);
    }
  };

  const handleStepStatus = async (delivery, nextStatus) => {
    clear();
    setSubmitting(true);
    try {
      await api.patch(`/deliveries/${delivery._id}/status`, { status: nextStatus });
      showSuccess(`Delivery moved to ${nextStatus}.`);
      await loadDeliveries();
    } catch (err) {
      showError(err, 'Status update rejected.');
      await loadDeliveries();
    } finally {
      setSubmitting(false);
    }
  };

  const handleProofUpload = async (delivery, file) => {
    if (!file) return;
    clear();
    setSubmitting(true);
    try {
      const urlRes = await api.post(`/deliveries/${delivery._id}/proof-url`, {
        fileName: file.name,
        contentType: file.type || 'image/jpeg'
      });
      const { uploadUrl, objectKey, s3Configured } = urlRes.data.data;

      if (s3Configured && uploadUrl) {
        await fetch(uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type || 'image/jpeg' },
          body: file
        });
        showSuccess('Delivery proof uploaded directly to AWS S3.');
      } else {
        showSuccess('AWS S3 not configured locally — generated dev-only proof key reference.');
      }
      setProofKeys((prev) => ({ ...prev, [delivery._id]: objectKey }));
    } catch (err) {
      showError(err, 'Could not prepare/upload proof image.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDialogConfirm = async (reason) => {
    const { type, delivery } = dialog;
    if (!delivery) return;
    clear();
    setSubmitting(true);
    try {
      if (type === 'confirm') {
        await api.post(
          `/deliveries/${delivery._id}/confirm`,
          { proofObjectKey: proofKeys[delivery._id] || null },
          withIdempotencyKey()
        );
        showSuccess('Receipt confirmed! Inventory marked delivered and requirement updated.');
      } else if (type === 'cancel') {
        await api.post(`/deliveries/${delivery._id}/cancel`, { reason });
        showSuccess('Delivery cancelled and reserved stock returned to available.');
      }
      setDialog({ open: false, type: null, delivery: null });
      await loadDeliveries();
    } catch (err) {
      showError(err, 'Delivery operation failed.');
      await loadDeliveries();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Delivery Tracking & Accountability</h1>
        <p className="mt-1 text-sm text-slate-500">
          Server-enforced lifecycle: Available → Assigned → Picked Up → In Transit → Delivered.
        </p>
      </div>

      <FeedbackBanner error={error} success={success} onDismiss={clear} />

      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="">All Visible Deliveries</option>
          {Object.values(DELIVERY_STATUS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-4">
        {loading ? (
          <LoadingState />
        ) : deliveries.length === 0 ? (
          <EmptyState
            title="No deliveries available"
            description="Approved allocations automatically create AVAILABLE delivery jobs here."
          />
        ) : (
          deliveries.map((del) => {
            const isAssignedToMe =
              String(del.volunteerId?._id || del.volunteerId) === String(user._id);
            const canVolunteerAct =
              user.role === USER_ROLES.ADMIN ||
              (user.role === USER_ROLES.VOLUNTEER && isAssignedToMe);
            const canConfirm =
              (user.role === USER_ROLES.ADMIN ||
                (user.role === USER_ROLES.SHELTER && del.shelterId === user.assignedShelterId)) &&
              del.status === DELIVERY_STATUS.IN_TRANSIT;
            const canCancel =
              [DELIVERY_STATUS.AVAILABLE, DELIVERY_STATUS.ASSIGNED].includes(del.status) &&
              (user.role === USER_ROLES.ADMIN ||
                user.role === USER_ROLES.COORDINATOR ||
                (user.role === USER_ROLES.VOLUNTEER && isAssignedToMe));

            return (
              <div
                key={del._id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {del.centreId} → {del.shelterId}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                        {del.quantity} {del.itemType}
                      </span>
                      <StatusBadge status={del.status} />
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Volunteer:{' '}
                      <strong className="text-slate-700">
                        {del.volunteerId?.name || 'Unassigned'}
                      </strong>
                      {del.proofObjectKey && (
                        <span className="ml-3 text-emerald-700">Proof attached ✓</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {del.status === DELIVERY_STATUS.AVAILABLE &&
                      user.role === USER_ROLES.VOLUNTEER && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleClaim(del)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          <Hand className="h-3.5 w-3.5" /> Claim Job
                        </button>
                      )}

                    {del.status === DELIVERY_STATUS.ASSIGNED && canVolunteerAct && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleStepStatus(del, DELIVERY_STATUS.PICKED_UP)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        <PackageCheck className="h-3.5 w-3.5" /> Mark Picked Up
                      </button>
                    )}

                    {del.status === DELIVERY_STATUS.PICKED_UP && canVolunteerAct && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleStepStatus(del, DELIVERY_STATUS.IN_TRANSIT)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                      >
                        <Truck className="h-3.5 w-3.5" /> Mark In Transit
                      </button>
                    )}

                    {del.status === DELIVERY_STATUS.IN_TRANSIT && canVolunteerAct && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <Camera className="h-3.5 w-3.5" />
                        <span>Upload Proof</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => handleProofUpload(del, e.target.files?.[0])}
                        />
                      </label>
                    )}

                    {canConfirm && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setDialog({ open: true, type: 'confirm', delivery: del })}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Receipt
                      </button>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setDialog({ open: true, type: 'cancel', delivery: del })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </button>
                    )}
                  </div>
                </div>

                <DeliveryStepper status={del.status} />
              </div>
            );
          })
        )}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <PaginationBar pagination={pagination} onPageChange={setPage} />
        </div>
      </div>

      <ConfirmDialog
        open={dialog.open}
        title={
          dialog.type === 'confirm'
            ? 'Confirm Physical Delivery Receipt'
            : 'Cancel Pre-Pickup Delivery'
        }
        description={
          dialog.type === 'confirm'
            ? `Confirm ${dialog.delivery?.quantity} ${dialog.delivery?.itemType} arrived safely at ${dialog.delivery?.shelterId}? This marks the allocation FULFILLED.`
            : 'Cancelling returns reserved stock to available inventory and releases the allocation.'
        }
        confirmLabel={dialog.type === 'confirm' ? 'Confirm Receipt' : 'Cancel Delivery'}
        tone={dialog.type === 'confirm' ? 'primary' : 'danger'}
        requireReason={dialog.type === 'cancel'}
        defaultReason="Volunteer unable to complete pickup"
        submitting={submitting}
        onConfirm={handleDialogConfirm}
        onCancel={() => setDialog({ open: false, type: null, delivery: null })}
      />
    </div>
  );
}
