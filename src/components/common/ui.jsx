import { Children, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LuX, LuInbox, LuChevronRight, LuCircleCheck, LuCircleAlert, LuTriangleAlert, LuInfo } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { Link, useLocation, useSearchParams } from '../../lib/router.jsx';

export const cx = (...c) => c.filter(Boolean).join(' ');

const VARIANTS = {
  primary: 'bg-primary text-white hover:bg-primary-dark border border-transparent',
  secondary: 'bg-white text-ink border border-line hover:bg-canvas',
  ghost: 'bg-transparent text-muted hover:bg-canvas hover:text-ink border border-transparent',
  danger: 'bg-danger-ink text-white hover:brightness-95 border border-transparent',
};
export function Button({ variant = 'secondary', size = 'md', icon: Icon, children, className, ...rest }) {
  return (
    <button type="button" className={cx('inline-flex items-center justify-center gap-2 rounded-[10px] font-medium whitespace-nowrap transition-colors disabled:opacity-50', size === 'sm' ? 'h-8 px-3 text-[0.86rem]' : 'h-10 px-4', VARIANTS[variant], className)} {...rest}>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
      {children}
    </button>
  );
}
export function IconButton({ icon: Icon, label, className, tone, ...rest }) {
  return (
    <button type="button" title={label} aria-label={label} className={cx('inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas', tone === 'danger' ? 'hover:text-danger-ink hover:bg-danger-soft' : 'hover:text-ink', className)} {...rest}>
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

export function Card({ title, subtitle, action, children, className, bodyClass }) {
  return (
    <section className={cx('min-w-0 rounded-[14px] border border-line bg-surface shadow-card', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-[1.02rem] font-semibold">{title}</h2>
            {subtitle && <p className="text-[0.85rem] text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cx('p-4 sm:p-5', bodyClass)}>{children}</div>
    </section>
  );
}

const TONES = {
  green: 'bg-success-soft text-success-ink',
  amber: 'bg-warning-soft text-warning-ink',
  red: 'bg-danger-soft text-danger-ink',
  blue: 'bg-info-soft text-[#254B96]',
  grey: 'bg-[#EEF1EF] text-muted',
};
const STATUS_TONE = {
  Active: 'green', Operational: 'green', Paid: 'green', Done: 'green', Completed: 'green', Delivered: 'green', 'In stock': 'green', Approved: 'green', Present: 'green', Hatched: 'green', Resolved: 'green', Received: 'green', Confirmed: 'blue',
  Partial: 'amber', 'Low stock': 'amber', Expiring: 'amber', Pending: 'amber', Scheduled: 'blue', 'Under repair': 'amber', 'Under maintenance': 'amber', 'Half day': 'amber', Medium: 'amber', Candled: 'blue', Incubating: 'blue', 'In hatcher': 'amber', 'In progress': 'blue', 'Under review': 'amber', Dispatched: 'blue', Order: 'blue', Leave: 'blue', Open: 'amber',
  Unpaid: 'red', Overdue: 'red', Expired: 'red', 'Out of stock': 'red', Critical: 'red', High: 'red', Absent: 'red', Rejected: 'red', 'Out of service': 'red', Breakdown: 'red',
};
export const Badge = ({ children, tone }) => (
  <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-[0.78rem] font-medium whitespace-nowrap', TONES[tone || STATUS_TONE[children] || 'grey'])}>{children}</span>
);

export function StatCard({ label, value, hint, icon: Icon, tone = 'primary', to }) {
  const { t } = useApp();
  const color = { primary: 'bg-primary-soft text-primary', warning: 'bg-warning-soft text-warning-ink', danger: 'bg-danger-soft text-danger-ink', info: 'bg-info-soft text-info' }[tone];
  const body = (
    <div className="flex h-full items-start gap-3 rounded-[12px] border border-line bg-surface p-3.5 shadow-card transition-colors hover:border-[#CFDAD3]">
      {Icon && <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-[10px]', color)}><Icon className="size-[18px]" aria-hidden /></span>}
      <div className="min-w-0">
        <p className="text-[0.82rem] leading-tight text-muted">{t(label)}</p>
        <p className="mt-1 text-[1.28rem] leading-tight font-semibold break-words" data-kpi={label}>{value}</p>
        {hint && <p className="mt-0.5 text-[0.78rem] text-muted">{hint}</p>}
      </div>
    </div>
  );
  return to ? <Link to={to} className="block">{body}</Link> : body;
}
export const StatGrid = ({ children }) => {
  const six = Children.toArray(children).length === 6;
  return <div className={cx('grid grid-cols-2 gap-3 md:grid-cols-3', !six && 'xl:grid-cols-4')}>{children}</div>;
};

export function EmptyState({ title = 'Nothing here yet', message, action, icon: Icon = LuInbox }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-canvas text-muted"><Icon className="size-5" aria-hidden /></span>
      <p className="font-semibold">{title}</p>
      {message && <p className="mt-1 max-w-sm text-[0.88rem] text-muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Progress({ value, tone }) {
  const v = Math.max(0, Math.min(100, value || 0));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E9EEEB]" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full', tone === 'warning' ? 'bg-warning' : tone === 'danger' ? 'bg-danger' : 'bg-secondary')} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Overlay({ title, onClose, children, footer, side, wide }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus();
    const on = (e) => {
      const all = document.querySelectorAll('[data-overlay]');
      if (e.key === 'Escape' && all[all.length - 1] === ref.current) close.current();
    };
    window.addEventListener('keydown', on);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', on);
      if (!document.querySelector('[data-overlay]')) document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, []);
  return createPortal(
    <div className={cx('no-print fixed inset-0 z-50 flex bg-[#14231c]/40', side ? 'justify-end' : 'items-end justify-center sm:items-center sm:p-4')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} data-overlay role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
        className={cx('animate-in flex max-h-full w-full flex-col bg-surface shadow-pop outline-none', side ? 'h-full max-w-md' : cx('max-h-[92dvh] rounded-t-[16px] sm:rounded-[14px]', wide ? 'max-w-4xl' : 'max-w-xl'))}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[1.08rem] font-semibold">{title}</h2>
          <IconButton icon={LuX} label="Close" onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Details({ items }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
      {items.filter(Boolean).map(([label, value]) => (
        <div key={label} className="border-b border-line py-2.5">
          <dt className="text-[0.8rem] text-muted">{label}</dt>
          <dd className="font-medium break-words">{value === '' || value === undefined || value === null ? '—' : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Dropdown({ trigger, children, align = 'end', width = 'w-56' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { pathname, search } = useLocation();
  useEffect(() => setOpen(false), [pathname, search]);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div className={cx('animate-in fixed inset-x-3 top-16 z-40 max-h-[70dvh] overflow-y-auto rounded-[12px] border border-line bg-surface p-1.5 shadow-pop sm:absolute sm:inset-x-auto sm:top-full sm:mt-2', align === 'end' ? 'sm:end-0' : 'sm:start-0', width === 'w-80' ? 'sm:w-80' : width === 'w-64' ? 'sm:w-64' : 'sm:w-56')}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}
export const MenuItem = ({ icon: Icon, children, active, ...rest }) => (
  <button type="button" className={cx('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start hover:bg-canvas', active && 'bg-primary-soft font-medium text-primary')} {...rest}>
    {Icon && <Icon className="size-4 shrink-0 text-muted" aria-hidden />}
    <span className="min-w-0 flex-1">{children}</span>
  </button>
);

/** Tabs kept in the URL (?tab=) so alerts can deep-link into them. */
export function useTabs(tabs) {
  const [params, setParams] = useSearchParams();
  const current = tabs.some(([k]) => k === params.get('tab')) ? params.get('tab') : tabs[0][0];
  const bar = (
    <div className="no-print flex gap-1 overflow-x-auto border-b border-line lg:flex-wrap" role="tablist">
      {tabs.map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={current === k} onClick={() => setParams({ tab: k })}
          className={cx('-mb-px border-b-2 px-3 py-2.5 font-medium whitespace-nowrap transition-colors', current === k ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink')}>
          {label}
        </button>
      ))}
    </div>
  );
  return [current, bar];
}

export function PageHeader({ title, description, crumbs = [], actions }) {
  const { t } = useApp();
  return (
    <div className="mb-5">
      <nav className="no-print mb-1.5 flex flex-wrap items-center gap-1 text-[0.82rem] text-muted" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-primary">{t('Dashboard')}</Link>
        {crumbs.map(([label, to]) => (
          <span key={label} className="flex items-center gap-1">
            <LuChevronRight className="size-3.5 rtl:rotate-180" aria-hidden />
            {to ? <Link to={to} className="hover:text-primary">{t(label)}</Link> : <span>{t(label)}</span>}
          </span>
        ))}
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[1.55rem] leading-tight font-bold tracking-tight">{t(title)}</h1>
          {description && <p className="mt-1 text-muted">{description}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts, dialog, closeDialog, t } = useApp();
  const Icon = { success: LuCircleCheck, error: LuCircleAlert, warning: LuTriangleAlert, info: LuInfo };
  return (
    <>
      {createPortal(
        <div className="no-print pointer-events-none fixed end-3 bottom-3 z-[70] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2" aria-live="polite">
          {toasts.map((x) => {
            const I = Icon[x.tone];
            return (
              <div key={x.id} className="animate-in pointer-events-auto flex items-start gap-2.5 rounded-[12px] border border-line bg-surface p-3 shadow-pop">
                <I className={cx('mt-0.5 size-4 shrink-0', x.tone === 'error' ? 'text-danger' : x.tone === 'warning' ? 'text-warning' : 'text-success')} aria-hidden />
                <p>{x.message}</p>
              </div>
            );
          })}
        </div>, document.body)}
      {dialog && (
        <Overlay title={dialog.title} onClose={() => closeDialog(false)}
          footer={<>
            <Button onClick={() => closeDialog(false)}>{t('Cancel')}</Button>
            <Button variant={dialog.danger ? 'danger' : 'primary'} onClick={() => closeDialog(true)} data-testid="confirm-yes">{dialog.confirmLabel || 'Confirm'}</Button>
          </>}>
          <p className="text-muted">{dialog.message}</p>
        </Overlay>
      )}
    </>
  );
}
