import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownCircle,
  CheckCircle2,
  Clock,
  Info,
  Package,
  Truck,
  XCircle
} from 'lucide-react';

const URGENCY_STYLES = {
  CRITICAL: {
    cls: 'bg-red-50 text-red-800 border-red-300 ring-1 ring-red-200',
    Icon: AlertOctagon,
    label: 'Critical'
  },
  HIGH: {
    cls: 'bg-orange-50 text-orange-800 border-orange-300',
    Icon: AlertTriangle,
    label: 'High'
  },
  MEDIUM: {
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
    Icon: Clock,
    label: 'Medium'
  },
  LOW: {
    cls: 'bg-slate-100 text-slate-700 border-slate-300',
    Icon: ArrowDownCircle,
    label: 'Low'
  }
};

export function UrgencyBadge({ urgency }) {
  const cfg = URGENCY_STYLES[urgency] || URGENCY_STYLES.LOW;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

const STATUS_MAP = {
  // Requirement statuses
  OPEN: { cls: 'bg-blue-50 text-blue-800 border-blue-200', label: 'Open', Icon: Info },
  PARTIAL: { cls: 'bg-amber-50 text-amber-800 border-amber-200', label: 'Partially Covered', Icon: Clock },
  MET: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', label: 'Met', Icon: CheckCircle2 },
  REDUCED: { cls: 'bg-purple-50 text-purple-800 border-purple-200', label: 'Reduced', Icon: AlertTriangle },
  // Allocation statuses
  PROPOSED: { cls: 'bg-indigo-50 text-indigo-800 border-indigo-200', label: 'Proposed', Icon: Info },
  RESERVED: { cls: 'bg-sky-50 text-sky-800 border-sky-200', label: 'Reserved', Icon: Package },
  RELEASED: { cls: 'bg-slate-100 text-slate-700 border-slate-300', label: 'Released', Icon: XCircle },
  FULFILLED: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', label: 'Fulfilled', Icon: CheckCircle2 },
  // Delivery statuses
  AVAILABLE: { cls: 'bg-teal-50 text-teal-800 border-teal-200', label: 'Available', Icon: Package },
  ASSIGNED: { cls: 'bg-blue-50 text-blue-800 border-blue-200', label: 'Assigned', Icon: Clock },
  PICKED_UP: { cls: 'bg-amber-50 text-amber-800 border-amber-200', label: 'Picked Up', Icon: Package },
  IN_TRANSIT: { cls: 'bg-violet-50 text-violet-800 border-violet-200', label: 'In Transit', Icon: Truck },
  DELIVERED: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', label: 'Delivered', Icon: CheckCircle2 },
  CANCELLED: { cls: 'bg-rose-50 text-rose-800 border-rose-200', label: 'Cancelled', Icon: XCircle },
  // Reconciliation statuses
  NOT_REQUIRED: { cls: 'bg-slate-50 text-slate-600 border-slate-200', label: 'No Reconciliation', Icon: Info },
  PENDING: { cls: 'bg-amber-50 text-amber-800 border-amber-200', label: 'Pending Reconcile', Icon: Clock },
  COMPLETED: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', label: 'Reconciled', Icon: CheckCircle2 },
  BLOCKED: { cls: 'bg-red-50 text-red-800 border-red-200', label: 'Blocked (In Transit)', Icon: AlertOctagon }
};

export function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] || {
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
    label: status || 'Unknown',
    Icon: Info
  };
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${cfg.cls}`}
      title={status}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function InventoryBucketsBar({ inventory }) {
  const total = Math.max(inventory.totalQuantity || 0, 1);
  const availPct = ((inventory.availableQuantity || 0) / total) * 100;
  const resPct = ((inventory.reservedQuantity || 0) / total) * 100;
  const transitPct = ((inventory.inTransitQuantity || 0) / total) * 100;
  const delPct = ((inventory.deliveredQuantity || 0) / total) * 100;

  return (
    <div className="space-y-1.5">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="bg-emerald-500"
          style={{ width: `${availPct}%` }}
          title={`Available: ${inventory.availableQuantity}`}
        />
        <div
          className="bg-sky-500"
          style={{ width: `${resPct}%` }}
          title={`Reserved: ${inventory.reservedQuantity}`}
        />
        <div
          className="bg-violet-500"
          style={{ width: `${transitPct}%` }}
          title={`In Transit: ${inventory.inTransitQuantity}`}
        />
        <div
          className="bg-slate-600"
          style={{ width: `${delPct}%` }}
          title={`Delivered: ${inventory.deliveredQuantity}`}
        />
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Avail: <strong className="text-slate-900">{inventory.availableQuantity}</strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky-500" />
          Res: <strong className="text-slate-900">{inventory.reservedQuantity}</strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-500" />
          Transit: <strong className="text-slate-900">{inventory.inTransitQuantity}</strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-600" />
          Deliv: <strong className="text-slate-900">{inventory.deliveredQuantity}</strong>
        </span>
      </div>
    </div>
  );
}
