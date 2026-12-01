import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { Button } from './Button.jsx';

const cx = (...a) => a.filter(Boolean).join(' ');

const pctText = p => (Math.abs(p) >= 10 ? Math.round(Math.abs(p)) : Math.abs(p).toFixed(1).replace(/\.0$/, '')) + '%';

/** Change chip: ▲ 12% vs yesterday. pct null/undefined renders nothing. */
export function Trend({ pct, label }) {
  if (pct === null || pct === undefined) return null;
  const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
  return (
    <span className={`ds-trend ds-trend--${dir}`} title={`${pct > 0 ? '+' : ''}${pct}% ${label || ''}`.trim()}>
      {dir != 'flat' && <Icon name={dir == 'up' ? 'arrowUp' : 'arrowDown'} size={12} />}
      <b>{dir == 'flat' ? 'No change' : pctText(pct)}</b>{label && <span className="ds-trend__label">{label}</span>}
    </span>
  );
}

/** Thin progress bar with a label and percent. value 0..1. */
export function Progress({ value, label, tone }) {
  const v = Math.max(0, Math.min(1, +value || 0)), pct = Math.round(v * 100);
  return (
    <div className="ds-progress-block">
      <div className="ds-progress-block__head"><span>{label}</span><b>{pct}%</b></div>
      <div className={`ds-progress${tone ? ` ds-progress--${tone}` : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={typeof label == 'string' ? label : undefined}><i style={{ width: pct + '%' }} /></div>
    </div>
  );
}

/**
 * KPI / stat card. tone: brand | success | warning | danger | violet | teal.
 *   value, meta            headline figure and a line under it
 *   trend {pct,label}      change vs a previous period
 *   progress {value,label} share of something (0..1)
 *   split [[label,value,tone,tip]], splitLabel   secondary figures. Pass onSplitToggle(next) + splitOpen to
 *                          make them collapsible (a "Collection details" toggle); without it they are always shown
 *   onClick, linkLabel     drill-down: clicking the card or its link button calls onClick
 */
export function StatCard({ label, caption, value, meta, icon, tone = 'brand', onClick, linkLabel, foot, split, splitLabel, splitOpen, onSplitToggle, splitToggleLabel = 'Collection details', trend, progress, title, className }) {
  const detailsId = useId();
  const collapsible = !!onSplitToggle, showSplit = !collapsible || !!splitOpen;
  // The card is clickable for mouse users; buttons and links inside it handle their own clicks.
  const click = onClick ? e => { if (!e.target.closest('button, a')) onClick(); } : undefined;
  return (
    <div onClick={click} title={title} className={cx('ds-card ds-stat', `ds-stat--${tone}`, onClick && 'ds-stat--clickable', className)}>
      <div className="ds-stat__head">
        {icon && <span className="ds-stat__icon"><Icon name={icon} /></span>}
        <div className="ds-stat__title"><div className="ds-stat__label">{label}</div>{caption && <div className="ds-stat__caption">{caption}</div>}</div>
      </div>
      <div className="ds-stat__value">{value}</div>
      {trend && <div className="ds-stat__trend"><Trend pct={trend.pct} label={trend.label} /></div>}
      {meta && <div className="ds-stat__meta">{meta}</div>}
      {progress && <Progress {...progress} />}
      {split && (
        <div className="ds-stat__details">
          {collapsible && (
            <button type="button" className="ds-stat__more" aria-expanded={!!splitOpen} aria-controls={splitOpen ? detailsId : undefined} onClick={() => onSplitToggle(!splitOpen)}>
              <span>{splitToggleLabel}</span><Icon name="chevronDown" />
            </button>
          )}
          {showSplit && (
            <div className="ds-stat__split" id={detailsId}>
              {splitLabel && <div className="ds-stat__split-label">{splitLabel}</div>}
              {split.map(([l, v, t, tip], i) => <div key={i} title={tip}><small>{l}</small><b className={t ? `ds-text-${t}` : undefined}>{v}</b></div>)}
            </div>
          )}
        </div>
      )}
      {(foot || linkLabel) && (
        <div className="ds-stat__foot">{foot}
          {linkLabel && <button type="button" className="ds-stat__link" onClick={onClick}>{linkLabel}</button>}
        </div>
      )}
    </div>
  );
}

/* ---------- Toasts ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children, duration = 2800 }) {
  const [items, setItems] = useState([]);
  const toast = useCallback(msg => {
    if (!msg) return;
    const id = Math.random();
    setItems(l => [...l.slice(-2), { id, msg }]);
    setTimeout(() => setItems(l => l.filter(x => x.id !== id)), duration);
  }, [duration]);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="ds-toasts np" role="status" aria-live="polite">
        {items.map(t => <div key={t.id} className="ds-toast">{t.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Modal ---------- */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Dialog: labelled, traps Tab inside, closes on Escape or backdrop click, and returns focus to what opened it. */
export function Modal({ open, title, onClose, children, footer, width }) {
  const ref = useRef(), titleId = useId(), closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement, box = ref.current;
    const list = () => [...box.querySelectorAll(FOCUSABLE)].filter(e => e.offsetParent !== null);
    const key = e => {
      if (e.key === 'Escape') { closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      const f = list(); if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    addEventListener('keydown', key);
    (box.querySelector('input, select, textarea, button:not([data-close])') || box).focus();
    return () => { removeEventListener('keydown', key); if (opener && opener.focus) opener.focus(); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="ds-overlay np" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ds-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={ref} style={width ? { width: `min(${width}px, 100%)` } : undefined}>
        <div className="ds-modal__head"><h2 id={titleId}>{title}</h2><Button variant="ghost" icon="x" label="Close" data-close onClick={onClose} /></div>
        <div className="ds-modal__body">{children}</div>
        {footer && <div className="ds-modal__foot">{footer}</div>}
      </div>
    </div>
  );
}
