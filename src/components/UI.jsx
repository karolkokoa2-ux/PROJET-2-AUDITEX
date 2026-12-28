import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';

export function HeroBanner({ eyebrow, title, subtitle, icon: Icon }) {
  return (
    <div className="hero-banner relative overflow-hidden rounded-xl px-6 py-5 text-white shadow-sm">
      <div className="relative z-10 max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/90">
          {eyebrow}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-[26px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-emerald-50/90">{subtitle}</p>
        )}
      </div>
      {Icon && (
        <Icon
          className="pointer-events-none absolute -right-2 top-1/2 h-24 w-24 -translate-y-1/2 text-white/15"
          strokeWidth={1.5}
        />
      )}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  iconClass = 'text-emerald-700',
  valueClass = 'text-slate-900',
  sub,
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      {Icon && (
        <div className="mb-2">
          <Icon className={`h-4 w-4 ${iconClass}`} strokeWidth={2.2} />
        </div>
      )}
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${valueClass}`}>
        {value}
      </p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export function FinanceKpiCard({ label, value, icon: Icon, boxClass, iconClass }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{value}</p>
      </div>
      <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${boxClass}`}>
        <Icon className={`h-5 w-5 ${iconClass}`} strokeWidth={2} />
      </div>
    </div>
  );
}

export function StatusBadge({ status }) {
  const styles = {
    disponible: 'bg-emerald-600 text-white',
    actif: 'bg-emerald-600 text-white',
    active: 'bg-emerald-600 text-white',
    encaissee: 'bg-emerald-600 text-white',
    ouverte: 'bg-emerald-600 text-white',
    stock_faible: 'bg-amber-400 text-slate-900',
    partielle: 'bg-amber-400 text-slate-900',
    cloturee: 'bg-amber-400 text-slate-900',
    rupture: 'bg-rose-600 text-white',
    non_encaissee: 'bg-rose-600 text-white',
    inactif: 'bg-slate-400 text-white',
    inactive: 'bg-slate-400 text-white',
  };
  const labels = {
    disponible: 'Disponible',
    actif: 'Actif',
    active: 'Active',
    encaissee: 'Encaissée',
    ouverte: 'Ouverte',
    stock_faible: 'Stock faible',
    partielle: 'Partiel',
    cloturee: 'Clôturée',
    rupture: 'Rupture',
    non_encaissee: 'Non encaissée',
    inactif: 'Inactif',
    inactive: 'Inactive',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
        styles[status] || 'bg-slate-200 text-slate-700'
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

export function Modal({ open, onClose, title, icon: Icon, maxWidth = 'max-w-lg', children, footer }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div
        className={`flex max-h-[92vh] w-full ${maxWidth} flex-col overflow-hidden rounded-xl bg-white shadow-2xl`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            {Icon && <Icon className="h-4 w-4 text-slate-600" />}
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;
  const isErr = toast.type === 'error';
  const isInfo = toast.type === 'info';
  return (
    <div className="fixed bottom-5 right-5 z-[60] max-w-sm">
      <div
        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
          isErr
            ? 'border-rose-200 bg-rose-50 text-rose-800'
            : isInfo
              ? 'border-sky-200 bg-sky-50 text-sky-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
        }`}
      >
        {isErr ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        ) : isInfo ? (
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <span className="flex-1">{toast.message}</span>
        <button onClick={onDismiss} className="opacity-60 hover:opacity-100">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-12">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
    </div>
  );
}
