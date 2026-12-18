import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertOctagon, ArrowRight, CheckCircle2, Package, Truck } from 'lucide-react';
import { FeedbackBanner, LoadingState } from '../components/FeedbackBanner.jsx';
import { InventoryBucketsBar, StatusBadge, UrgencyBadge } from '../components/StatusBadges.jsx';
import { ITEM_LABELS, USER_ROLES } from '../constants/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFeedback } from '../hooks/useFeedback.js';
import { api } from '../services/api.js';

function KpiCard({ label, value, subtext, accent = 'slate' }) {
  const borderAccent = {
    slate: 'border-l-slate-700',
    sky: 'border-l-sky-600',
    emerald: 'border-l-emerald-600',
    red: 'border-l-red-600',
    violet: 'border-l-violet-600'
  }[accent];

  return (
    <div className={`rounded-xl border border-slate-200 border-l-4 ${borderAccent} bg-white p-4 shadow-xs`}>
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
      {subtext && <div className="mt-1 text-xs text-slate-500">{subtext}</div>}
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { error, showError, clear } = useFeedback();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    clear();
    try {
      const endpointByRole = {
        [USER_ROLES.ADMIN]: '/dashboard/admin',
        [USER_ROLES.COORDINATOR]: '/dashboard/coordinator',
        [USER_ROLES.SHELTER]: '/dashboard/shelter',
        [USER_ROLES.VOLUNTEER]: '/dashboard/volunteer'
      };
      const res = await api.get(endpointByRole[user.role]);
      setData(res.data.data);
    } catch (err) {
      showError(err, 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [user.role, clear, showError]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) return <LoadingState label="Loading operational dashboard..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {user.role === USER_ROLES.ADMIN && 'Platform Operations Dashboard'}
            {user.role === USER_ROLES.COORDINATOR && `Centre ${user.assignedCentreId} Operations`}
            {user.role === USER_ROLES.SHELTER && `Shelter ${user.assignedShelterId} Overview`}
            {user.role === USER_ROLES.VOLUNTEER && 'Volunteer Dispatch Board'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live supply visibility, priority demand, and delivery accountability.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Refresh Metrics
        </button>
      </div>

      <FeedbackBanner error={error} onDismiss={clear} />

      {user.role === USER_ROLES.ADMIN && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total Inventory Units"
              value={data.kpis.inventoryTotals.totalQuantity}
              subtext={`${data.kpis.inventoryTotals.availableQuantity} available across ${data.kpis.centresCount} centres`}
              accent="emerald"
            />
            <KpiCard
              label="Active Requirements"
              value={data.kpis.activeRequirementsCount}
              subtext={`${data.kpis.criticalRequirementsCount} CRITICAL across ${data.kpis.sheltersCount} shelters`}
              accent="red"
            />
            <KpiCard
              label="Allocations Pipeline"
              value={`${data.kpis.proposedAllocationsCount} Proposed`}
              subtext={`${data.kpis.reservedAllocationsCount} reserved awaiting fulfillment`}
              accent="sky"
            />
            <KpiCard
              label="Deliveries Status"
              value={`${data.kpis.inTransitDeliveriesCount} In Transit`}
              subtext={`${data.kpis.availableDeliveriesCount} available · ${data.kpis.completedDeliveriesCount} delivered`}
              accent="violet"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Stock by Item Type</h2>
                <Link to="/inventory" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline">
                  Manage Inventory <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="mt-4 space-y-4">
                {Object.entries(data.stockByItemType).map(([itemType, bucket]) => (
                  <div key={itemType} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span>{ITEM_LABELS[itemType] || itemType}</span>
                      <span>Total: {bucket.totalQuantity}</span>
                    </div>
                    <InventoryBucketsBar inventory={bucket} />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent Audit Activity</h2>
                <Link to="/audit" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline">
                  Full Audit Log <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="mt-4 divide-y divide-slate-100">
                {data.recentActivity.length === 0 ? (
                  <p className="text-xs text-slate-500">No recent audit events.</p>
                ) : (
                  data.recentActivity.slice(0, 7).map((log) => (
                    <div key={log._id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <span className="font-semibold text-slate-800">{log.eventType}</span>
                        <div className="text-slate-500">
                          {log.entityType} · {log.actorId?.name || 'System'}
                        </div>
                      </div>
                      <div className="text-right text-slate-500">
                        {log.quantity !== null && log.quantity !== undefined && (
                          <div className="font-semibold text-slate-800">Qty: {log.quantity}</div>
                        )}
                        <div>{new Date(log.timestamp).toLocaleTimeString()}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {user.role === USER_ROLES.COORDINATOR && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Assigned Centre" value={data.centreId} subtext="Scoped access enforced" accent="sky" />
            <KpiCard label="Proposed Allocations" value={data.proposedAllocationsCount} subtext="Awaiting approval" accent="slate" />
            <KpiCard label="Pending Pickups" value={data.pendingPickupsCount} subtext="Available or assigned" accent="violet" />
            <KpiCard label="In-Transit Dispatches" value={data.inTransitCount} subtext={`${data.activeRequirementsCount} active needs`} accent="emerald" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Centre {data.centreId} Inventory Buckets</h2>
              <Link to="/inventory" className="text-xs font-semibold text-sky-700 hover:underline">
                Register Donation →
              </Link>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {data.inventories.map((inv) => (
                <div key={inv._id} className="rounded-lg border border-slate-200 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-900">
                    <span>{ITEM_LABELS[inv.itemType] || inv.itemType}</span>
                    <span className="text-xs text-slate-500">Total: {inv.totalQuantity}</span>
                  </div>
                  <InventoryBucketsBar inventory={inv} />
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {user.role === USER_ROLES.SHELTER && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              label="Shelter"
              value={data.shelter?.name || data.shelterId}
              subtext={`Occupancy: ${data.shelter?.currentOccupancy ?? '-'} / ${data.shelter?.capacity ?? '-'}`}
              accent="sky"
            />
            <KpiCard
              label="Requirements Submitted"
              value={data.requirements.length}
              subtext="Manage quantities & urgency"
              accent="red"
            />
            <KpiCard
              label="Incoming Awaiting Receipt"
              value={data.awaitingReceiptCount}
              subtext="Confirm on Deliveries page"
              accent="emerald"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Your Active Requirements</h2>
              <Link to="/requirements" className="text-xs font-semibold text-sky-700 hover:underline">
                Create or Update Requirement →
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {data.requirements.map((req) => (
                <div key={req._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <UrgencyBadge urgency={req.urgency} />
                    <span className="font-semibold text-slate-900">{req.itemType}</span>
                    <StatusBadge status={req.status} />
                  </div>
                  <div className="text-slate-600">
                    Requested: <strong>{req.requestedQuantity}</strong> · Allocated:{' '}
                    <strong>{req.allocatedQuantity}</strong> · Fulfilled:{' '}
                    <strong>{req.fulfilledQuantity}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {user.role === USER_ROLES.VOLUNTEER && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard label="Available Jobs" value={data.availableCount} subtext="Ready to claim" accent="sky" />
            <KpiCard label="My Active Deliveries" value={data.activeCount} subtext="Assigned / Picked Up / In Transit" accent="violet" />
            <KpiCard label="Completed Deliveries" value={data.completedCount} subtext="Confirmed by shelters" accent="emerald" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Truck className="h-4 w-4 text-sky-600" />
                <span>Quick Jump to Delivery Queue</span>
              </h2>
              <Link to="/deliveries" className="text-xs font-semibold text-sky-700 hover:underline">
                Open Deliveries Workspace →
              </Link>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Claim available pickup jobs atomically, step them through pickup and transit, and
              attach delivery proof images.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800">
                <Package className="h-4 w-4" />
                {data.availableCount} open pickup(s)
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                {data.completedCount} completed run(s)
              </div>
              {data.activeCount > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                  <AlertOctagon className="h-4 w-4" />
                  {data.activeCount} active job(s) in progress
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
