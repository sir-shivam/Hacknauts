import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';

export function FeedbackBanner({ error, success, onDismiss }) {
  if (!error && !success) return null;

  if (error) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
        {onDismiss && (
          <button type="button" onClick={onDismiss} className="text-rose-500 hover:text-rose-800">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <span>{success}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="text-emerald-600 hover:text-emerald-900">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Loading records...' }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-12 text-sm text-slate-600">
      <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
