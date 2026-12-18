import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Snowflake } from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useFeedback } from '../hooks/useFeedback.js';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@reliefloop.demo', role: 'Platform Admin' },
  { label: 'Coordinator (C001)', email: 'coord.c001@reliefloop.demo', role: 'North Depot' },
  { label: 'Shelter (S001)', email: 'shelter.s001@reliefloop.demo', role: 'Yamuna Shelter' },
  { label: 'Volunteer 1', email: 'volunteer1@reliefloop.demo', role: 'Field Driver' }
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { error, showError, clear } = useFeedback();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    clear();
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      showError(err, 'Invalid login credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('ReliefLoop@2026');
    clear();
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-100 px-4 py-10">
      <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg md:grid-cols-2">
        <div className="flex flex-col justify-between bg-slate-900 p-8 text-white">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-500/20 px-3 py-1 text-xs font-semibold text-sky-300">
              <Snowflake className="h-3.5 w-3.5" />
              <span>Winter Relief Coordination</span>
            </div>
            <h1 className="mt-4 flex items-center gap-2 text-2xl font-bold tracking-tight">
              <ShieldCheck className="h-6 w-6 text-sky-400" />
              <span>ReliefLoop</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Deterministic urgency-based allocation, atomic concurrency locking, mid-route
              reconciliation, and end-to-end delivery accountability across winter shelters.
            </p>
          </div>

          <div className="mt-8 rounded-xl border border-slate-700/80 bg-slate-800/70 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Seeded Demo Accounts (Quick Fill)
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Password for seeded demo users: <code className="text-sky-300">ReliefLoop@2026</code>
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  className="rounded-lg border border-slate-700 bg-slate-900/60 px-2.5 py-2 text-left transition hover:border-sky-500"
                >
                  <div className="text-xs font-semibold text-white">{acc.label}</div>
                  <div className="text-[10px] text-slate-400">{acc.role}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-8">
          <h2 className="text-xl font-bold text-slate-900">Sign in to ReliefLoop</h2>
          <p className="mt-1 text-sm text-slate-500">
            Role-scoped access for Admins, Coordinators, Shelters, and Volunteers.
          </p>

          <div className="mt-4">
            <FeedbackBanner error={error} onDismiss={clear} />
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@reliefloop.demo"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-600">
            New volunteer?{' '}
            <Link to="/register" className="font-semibold text-sky-700 hover:underline">
              Create a Volunteer account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
