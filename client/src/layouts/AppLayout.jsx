import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  Building2,
  ClipboardList,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  Truck,
  X
} from 'lucide-react';
import { USER_ROLES } from '../constants/index.js';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: [USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER, USER_ROLES.VOLUNTEER]
  },
  {
    to: '/inventory',
    label: 'Donations & Inventory',
    icon: Package,
    roles: [USER_ROLES.ADMIN, USER_ROLES.COORDINATOR]
  },
  {
    to: '/requirements',
    label: 'Shelter Requirements',
    icon: ClipboardList,
    roles: [USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER]
  },
  {
    to: '/allocations',
    label: 'Allocations',
    icon: GitBranch,
    roles: [USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER]
  },
  {
    to: '/deliveries',
    label: 'Deliveries',
    icon: Truck,
    roles: [USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER, USER_ROLES.VOLUNTEER]
  },
  {
    to: '/admin/operations',
    label: 'Centres, Shelters & Users',
    icon: Building2,
    roles: [USER_ROLES.ADMIN]
  },
  {
    to: '/audit',
    label: 'Audit & Ledger',
    icon: Activity,
    roles: [USER_ROLES.ADMIN, USER_ROLES.COORDINATOR]
  }
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user?.role));

  const scopeBadge = user?.assignedCentreId
    ? `Centre ${user.assignedCentreId}`
    : user?.assignedShelterId
      ? `Shelter ${user.assignedShelterId}`
      : 'Platform Scope';

  const SidebarBody = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">ReliefLoop</div>
            <div className="text-[11px] text-slate-400">Winter Relief Ops</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-lg bg-slate-800/80 p-3">
          <div className="truncate text-xs font-semibold text-white">{user?.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
              {user?.role}
            </span>
            <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300">
              {scopeBadge}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarBody}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 shrink-0">{SidebarBody}</div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Team Hacknauts · ReliefLoop
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="hidden sm:inline">{user?.email}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
              {user?.role}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
