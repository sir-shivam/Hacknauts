import { useCallback, useEffect, useState } from 'react';
import { Building2, Home, Users } from 'lucide-react';
import { FeedbackBanner, LoadingState } from '../components/FeedbackBanner.jsx';
import { USER_ROLES } from '../constants/index.js';
import { useFeedback } from '../hooks/useFeedback.js';
import { api } from '../services/api.js';

export function AdminOperationsPage() {
  const { error, success, showError, showSuccess, clear } = useFeedback();

  const [tab, setTab] = useState('centres');
  const [centres, setCentres] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [centreForm, setCentreForm] = useState({
    centreId: '',
    name: '',
    address: '',
    lat: '',
    lng: ''
  });
  const [shelterForm, setShelterForm] = useState({
    shelterId: '',
    name: '',
    address: '',
    capacity: '',
    currentOccupancy: '',
    lat: '',
    lng: ''
  });
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: USER_ROLES.COORDINATOR,
    assignedCentreId: 'C001',
    assignedShelterId: 'S001'
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes, uRes] = await Promise.all([
        api.get('/centres', { params: { limit: 100 } }),
        api.get('/shelters', { params: { limit: 100 } }),
        api.get('/users', { params: { limit: 100 } })
      ]);
      setCentres(cRes.data.data.centres || []);
      setShelters(sRes.data.data.shelters || []);
      setUsers(uRes.data.data.users || []);
    } catch (err) {
      showError(err, 'Failed to load admin directory.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateCentre = async (e) => {
    e.preventDefault();
    clear();
    setSubmitting(true);
    try {
      const payload = {
        centreId: centreForm.centreId,
        name: centreForm.name,
        address: centreForm.address,
        ...(centreForm.lat && centreForm.lng
          ? { location: { lat: Number(centreForm.lat), lng: Number(centreForm.lng) } }
          : {})
      };
      await api.post('/centres', payload);
      showSuccess(`Created collection centre ${centreForm.centreId.toUpperCase()}.`);
      setCentreForm({ centreId: '', name: '', address: '', lat: '', lng: '' });
      await loadAll();
    } catch (err) {
      showError(err, 'Could not create collection centre.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateShelter = async (e) => {
    e.preventDefault();
    clear();
    setSubmitting(true);
    try {
      const payload = {
        shelterId: shelterForm.shelterId,
        name: shelterForm.name,
        address: shelterForm.address,
        ...(shelterForm.capacity !== '' ? { capacity: Number(shelterForm.capacity) } : {}),
        ...(shelterForm.currentOccupancy !== ''
          ? { currentOccupancy: Number(shelterForm.currentOccupancy) }
          : {}),
        ...(shelterForm.lat && shelterForm.lng
          ? { location: { lat: Number(shelterForm.lat), lng: Number(shelterForm.lng) } }
          : {})
      };
      await api.post('/shelters', payload);
      showSuccess(`Created shelter ${shelterForm.shelterId.toUpperCase()}.`);
      setShelterForm({
        shelterId: '',
        name: '',
        address: '',
        capacity: '',
        currentOccupancy: '',
        lat: '',
        lng: ''
      });
      await loadAll();
    } catch (err) {
      showError(err, 'Could not create shelter.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    clear();
    setSubmitting(true);
    try {
      await api.post('/users', userForm);
      showSuccess(`Provisioned ${userForm.role} account for ${userForm.email}.`);
      setUserForm((prev) => ({ ...prev, name: '', email: '', password: '' }));
      await loadAll();
    } catch (err) {
      showError(err, 'Could not create user.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (kind, id, current) => {
    clear();
    try {
      await api.patch(`/${kind}/${id}/status`, { isActive: !current });
      showSuccess('Status updated.');
      await loadAll();
    } catch (err) {
      showError(err, 'Could not update status.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Centres, Shelters & Users</h1>
        <p className="mt-1 text-sm text-slate-500">
          Historical entities are preserved via active/inactive status flags—never hard-deleted.
        </p>
      </div>

      <FeedbackBanner error={error} success={success} onDismiss={clear} />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('centres')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === 'centres' ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" /> Centres ({centres.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('shelters')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === 'shelters' ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700'
          }`}
        >
          <Home className="h-3.5 w-3.5" /> Shelters ({shelters.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === 'users' ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700'
          }`}
        >
          <Users className="h-3.5 w-3.5" /> Users ({users.length})
        </button>
      </div>

      {loading ? (
        <LoadingState />
      ) : (
        <>
          {tab === 'centres' && (
            <div className="grid gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleCreateCentre}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
              >
                <h2 className="text-sm font-semibold text-slate-900">New Collection Centre</h2>
                <input
                  type="text"
                  required
                  placeholder="Centre ID (e.g. C004)"
                  value={centreForm.centreId}
                  onChange={(e) => setCentreForm({ ...centreForm, centreId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Centre Name"
                  value={centreForm.name}
                  onChange={(e) => setCentreForm({ ...centreForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Address"
                  value={centreForm.address}
                  onChange={(e) => setCentreForm({ ...centreForm, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    placeholder="Lat (optional)"
                    value={centreForm.lat}
                    onChange={(e) => setCentreForm({ ...centreForm, lat: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    step="any"
                    placeholder="Lng (optional)"
                    value={centreForm.lng}
                    onChange={(e) => setCentreForm({ ...centreForm, lng: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Create Centre
                </button>
              </form>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white lg:col-span-2">
                {centres.map((c) => (
                  <div key={c._id} className="flex items-center justify-between gap-4 p-4 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">
                        {c.centreId} — {c.name}
                      </div>
                      <div className="text-slate-500">{c.address}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleStatus('centres', c.centreId, c.isActive)}
                      className={`rounded-md px-3 py-1 font-semibold ${
                        c.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.isActive ? 'Active (Deactivate)' : 'Inactive (Activate)'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'shelters' && (
            <div className="grid gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleCreateShelter}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
              >
                <h2 className="text-sm font-semibold text-slate-900">New Shelter</h2>
                <input
                  type="text"
                  required
                  placeholder="Shelter ID (e.g. S004)"
                  value={shelterForm.shelterId}
                  onChange={(e) => setShelterForm({ ...shelterForm, shelterId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Shelter Name"
                  value={shelterForm.name}
                  onChange={(e) => setShelterForm({ ...shelterForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Address"
                  value={shelterForm.address}
                  onChange={(e) => setShelterForm({ ...shelterForm, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Capacity"
                    value={shelterForm.capacity}
                    onChange={(e) => setShelterForm({ ...shelterForm, capacity: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Occupancy"
                    value={shelterForm.currentOccupancy}
                    onChange={(e) =>
                      setShelterForm({ ...shelterForm, currentOccupancy: e.target.value })
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Create Shelter
                </button>
              </form>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white lg:col-span-2">
                {shelters.map((s) => (
                  <div key={s._id} className="flex items-center justify-between gap-4 p-4 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">
                        {s.shelterId} — {s.name}
                      </div>
                      <div className="text-slate-500">
                        {s.address} · Occupancy: {s.currentOccupancy ?? '-'} / {s.capacity ?? '-'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleStatus('shelters', s.shelterId, s.isActive)}
                      className={`rounded-md px-3 py-1 font-semibold ${
                        s.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {s.isActive ? 'Active (Deactivate)' : 'Inactive (Activate)'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="grid gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleCreateUser}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
              >
                <h2 className="text-sm font-semibold text-slate-900">Provision Account</h2>
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password"
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.values(USER_ROLES).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {userForm.role === USER_ROLES.COORDINATOR && (
                  <input
                    type="text"
                    required
                    placeholder="Assigned Centre ID (e.g. C001)"
                    value={userForm.assignedCentreId}
                    onChange={(e) => setUserForm({ ...userForm, assignedCentreId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                )}
                {userForm.role === USER_ROLES.SHELTER && (
                  <input
                    type="text"
                    required
                    placeholder="Assigned Shelter ID (e.g. S001)"
                    value={userForm.assignedShelterId}
                    onChange={(e) =>
                      setUserForm({ ...userForm, assignedShelterId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Create User
                </button>
              </form>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white lg:col-span-2">
                {users.map((u) => (
                  <div key={u._id} className="flex items-center justify-between gap-4 p-4 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">
                        {u.name} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5">{u.role}</span>
                      </div>
                      <div className="text-slate-500">
                        {u.email}
                        {u.assignedCentreId ? ` · Centre ${u.assignedCentreId}` : ''}
                        {u.assignedShelterId ? ` · Shelter ${u.assignedShelterId}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleStatus('users', u._id, u.isActive)}
                      className={`rounded-md px-3 py-1 font-semibold ${
                        u.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Disabled'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
