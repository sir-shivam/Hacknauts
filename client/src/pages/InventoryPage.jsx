import { useCallback, useEffect, useState } from 'react';
import { PackagePlus, SlidersHorizontal } from 'lucide-react';
import { EmptyState, FeedbackBanner, LoadingState } from '../components/FeedbackBanner.jsx';
import { PaginationBar } from '../components/PaginationBar.jsx';
import { InventoryBucketsBar } from '../components/StatusBadges.jsx';
import { ITEM_TYPES, USER_ROLES } from '../constants/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFeedback } from '../hooks/useFeedback.js';
import { api, withIdempotencyKey } from '../services/api.js';

export function InventoryPage() {
  const { user } = useAuth();
  const { error, success, showError, showSuccess, clear } = useFeedback();

  const [inventories, setInventories] = useState([]);
  const [donations, setDonations] = useState([]);
  const [centres, setCentres] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [donationForm, setDonationForm] = useState({
    centreId: user.assignedCentreId || 'C001',
    itemType: ITEM_TYPES.BLANKET,
    quantity: 50,
    donorName: '',
    condition: 'GOOD',
    notes: ''
  });

  const [adjustForm, setAdjustForm] = useState({
    centreId: 'C001',
    itemType: ITEM_TYPES.BLANKET,
    deltaQuantity: -5,
    reason: ''
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, donRes, cenRes] = await Promise.all([
        api.get('/inventories', { params: { limit: 100 } }),
        api.get('/donations', { params: { page, limit: 10 } }),
        api.get('/centres', { params: { limit: 50 } })
      ]);
      setInventories(invRes.data.data.inventories || []);
      setDonations(donRes.data.data.donations || []);
      setPagination(donRes.data.pagination || null);
      const loadedCentres = cenRes.data.data.centres || [];
      setCentres(loadedCentres);
      if (user.role === USER_ROLES.COORDINATOR && user.assignedCentreId) {
        setDonationForm((prev) => ({ ...prev, centreId: user.assignedCentreId }));
      } else if (loadedCentres.length > 0 && !donationForm.centreId) {
        setDonationForm((prev) => ({ ...prev, centreId: loadedCentres[0].centreId }));
      }
    } catch (err) {
      showError(err, 'Failed to load inventory and donations.');
    } finally {
      setLoading(false);
    }
  }, [page, user.role, user.assignedCentreId, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegisterDonation = async (e) => {
    e.preventDefault();
    clear();
    setSubmitting(true);
    try {
      await api.post(
        '/donations',
        {
          ...donationForm,
          quantity: Number(donationForm.quantity)
        },
        withIdempotencyKey()
      );
      showSuccess(`Recorded ${donationForm.quantity} ${donationForm.itemType} at ${donationForm.centreId}.`);
      setDonationForm((prev) => ({ ...prev, donorName: '', notes: '' }));
      await loadData();
    } catch (err) {
      showError(err, 'Could not register donation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustment = async (e) => {
    e.preventDefault();
    clear();
    setSubmitting(true);
    try {
      await api.post(
        '/inventories/adjustments',
        {
          ...adjustForm,
          deltaQuantity: Number(adjustForm.deltaQuantity)
        },
        withIdempotencyKey()
      );
      showSuccess(`Stock adjusted (${adjustForm.deltaQuantity}) for ${adjustForm.centreId} ${adjustForm.itemType}.`);
      setAdjustForm((prev) => ({ ...prev, reason: '' }));
      await loadData();
    } catch (err) {
      showError(err, 'Inventory adjustment rejected.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Donations & Inventory Ledger</h1>
        <p className="mt-1 text-sm text-slate-500">
          Every donation updates cumulative total and available stock atomically inside one transaction.
        </p>
      </div>

      <FeedbackBanner error={error} success={success} onDismiss={clear} />

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleRegisterDonation}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <PackagePlus className="h-4 w-4 text-sky-600" />
            <span>Register Donation</span>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Collection Centre</label>
              <select
                disabled={user.role === USER_ROLES.COORDINATOR}
                value={donationForm.centreId}
                onChange={(e) => setDonationForm({ ...donationForm, centreId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                {centres.map((c) => (
                  <option key={c.centreId} value={c.centreId}>
                    {c.centreId} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Item Type</label>
                <select
                  value={donationForm.itemType}
                  onChange={(e) => setDonationForm({ ...donationForm, itemType: e.target.value })}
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
                  value={donationForm.quantity}
                  onChange={(e) => setDonationForm({ ...donationForm, quantity: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Donor Name</label>
                <input
                  type="text"
                  placeholder="Anonymous"
                  value={donationForm.donorName}
                  onChange={(e) => setDonationForm({ ...donationForm, donorName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Condition</label>
                <select
                  value={donationForm.condition}
                  onChange={(e) => setDonationForm({ ...donationForm, condition: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="GOOD">GOOD</option>
                  <option value="NEW">NEW</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Notes</label>
              <input
                type="text"
                placeholder="Optional drive details"
                value={donationForm.notes}
                onChange={(e) => setDonationForm({ ...donationForm, notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Recording...' : 'Record Donation'}
            </button>
          </div>
        </form>

        <div className="space-y-6 lg:col-span-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Consolidated Inventory Buckets (Invariant Verified)
              </h2>
            </div>
            {loading ? (
              <LoadingState />
            ) : inventories.length === 0 ? (
              <EmptyState title="No inventory yet" description="Register a donation to create inventory." />
            ) : (
              <div className="divide-y divide-slate-100">
                {inventories.map((inv) => (
                  <div key={inv._id} className="grid items-center gap-4 px-5 py-3.5 sm:grid-cols-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {inv.centreId} · {inv.itemType}
                      </div>
                      <div className="text-xs text-slate-500">
                        Total: <strong>{inv.totalQuantity}</strong> · v{inv.version}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <InventoryBucketsBar inventory={inv} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {user.role === USER_ROLES.ADMIN && (
            <form
              onSubmit={handleAdjustment}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <SlidersHorizontal className="h-4 w-4 text-amber-600" />
                <span>Admin Stock Adjustment / Write-Off</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Negative adjustments only deduct from available stock (never reserved or in-transit).
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                <select
                  value={adjustForm.centreId}
                  onChange={(e) => setAdjustForm({ ...adjustForm, centreId: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {centres.map((c) => (
                    <option key={c.centreId} value={c.centreId}>
                      {c.centreId}
                    </option>
                  ))}
                </select>
                <select
                  value={adjustForm.itemType}
                  onChange={(e) => setAdjustForm({ ...adjustForm, itemType: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.values(ITEM_TYPES).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  value={adjustForm.deltaQuantity}
                  onChange={(e) => setAdjustForm({ ...adjustForm, deltaQuantity: e.target.value })}
                  placeholder="-5 or +10"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                  placeholder="Write-off reason"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="mt-3 rounded-lg border border-slate-300 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Apply Stock Adjustment
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Donation History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Centre</th>
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 font-semibold">Qty</th>
                <th className="px-4 py-3 font-semibold">Donor</th>
                <th className="px-4 py-3 font-semibold">Condition</th>
                <th className="px-4 py-3 font-semibold">Recorded By</th>
                <th className="px-4 py-3 font-semibold">Received At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {donations.map((d) => (
                <tr key={d._id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{d.centreId}</td>
                  <td className="px-4 py-3">{d.itemType}</td>
                  <td className="px-4 py-3 font-semibold text-emerald-700">+{d.quantity}</td>
                  <td className="px-4 py-3">{d.donorName}</td>
                  <td className="px-4 py-3">{d.condition}</td>
                  <td className="px-4 py-3 text-slate-600">{d.createdBy?.name || 'System'}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(d.receivedAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>
    </div>
  );
}
