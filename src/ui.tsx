import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { CaretDoubleLeft, CaretDoubleRight, CaretLeft, CaretRight, Minus, Plus, X } from '@phosphor-icons/react'
import { addDays, DAYS, iso, monthOf, MONTHS_LONG, short, weekStart } from '../shared/dates.ts'
import { useApp } from './store.tsx'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

export function Btn({ kind = 'soft', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'soft' | 'line' | 'white' }) {
  return <button type="button" {...p} className={cx('btn', kind, className)} />
}
export const IconBtn = ({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) =>
  <button type="button" aria-label={label} data-tip={label} {...p} className={cx('iconbtn', className)} />

export function Card({ title, icon, side, className, children, count }: { title?: ReactNode; icon?: ReactNode; side?: ReactNode; className?: string; children: ReactNode; count?: number }) {
  return <section className={cx('card', className)}>
    {(title || side) && <header className="card-head">{icon && <span className="headicon">{icon}</span>}<h2>{title}{count ? <span className="count">{count}</span> : null}</h2><div className="side">{side}</div></header>}
    {children}
  </section>
}
/** On phones a long row of tabs scrolls sideways. This brings the chosen one to the middle. */
export function useKeepInView(value: string) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const box = ref.current, on = box?.querySelector<HTMLElement>('[aria-pressed=true], [aria-current]'); if (box && on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2 }, [value])
  return ref
}
export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  const row = useKeepInView(value)
  return <div className="tabs" role="group" aria-label={label} ref={row}>{options.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)}><i /></button>
}
export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, unit, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; unit?: string; label: string }) {
  const [text, setText] = useState<string | null>(null)
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 10) / 10)))
  return <div className="stepper" role="group" aria-label={label}>
    <button type="button" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => set(value - step)}><Minus weight="bold" /></button>
    <label><input inputMode="decimal" aria-label={label} value={text ?? String(value)} onChange={e => setText(e.target.value)} onBlur={() => { const n = parseFloat(text ?? ''); if (Number.isFinite(n)) set(n); setText(null) }} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} style={{ width: `${Math.max(2, (text ?? String(value)).length)}ch` }} />{unit && <span>{unit}</span>}</label>
    <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => set(value + step)}><Plus weight="bold" /></button>
  </div>
}
export function Modal({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} className="modal" aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }} onMouseDown={e => { if (e.target === ref.current) onClose() }}>
    <div className="modal-in"><header><h2 id={id}>{title}</h2><button type="button" className="iconbtn" aria-label="Close" onClick={onClose}><X weight="bold" /></button></header><div className="modal-body">{children}</div>{foot && <footer>{foot}</footer>}</div>
  </dialog>
}
/** One dark tooltip for everything with data-tip, on hover and on keyboard focus. */
export function Tips() {
  const [t, setT] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let now: Element | null = null
    const show = (e: Event) => {
      const el = (e.target as Element).closest?.('[data-tip]') ?? null
      if (el === now) return
      now = el
      if (!el || (e.type === 'focusin' && !el.matches(':focus-visible'))) return setT(null)
      const r = el.getBoundingClientRect(), below = r.top < 90
      setT({ text: el.getAttribute('data-tip')!, x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below })
    }
    const hide = () => { now = null; setT(null) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && hide()
    document.addEventListener('pointerover', show); document.addEventListener('focusin', show); document.addEventListener('pointerdown', hide)
    window.addEventListener('scroll', hide, true); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerover', show); document.removeEventListener('focusin', show); document.removeEventListener('pointerdown', hide); window.removeEventListener('scroll', hide, true); document.removeEventListener('keydown', esc) }
  }, [])
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !t) return
    const w = el.offsetWidth / 2 + 8
    el.style.left = `${Math.min(innerWidth - w, Math.max(w, t.x))}px`
  }, [t])
  return t ? <div ref={ref} role="tooltip" className={cx('tip', t.below && 'below')} style={{ left: t.x, top: t.y }}>{t.text.split('\n').map((l, i) => i ? <span key={i}>{l}</span> : <b key={i}>{l}</b>)}</div> : null
}
export function ToastView() {
  const { toast, dismiss, undo, canUndo } = useApp()
  useEffect(() => { if (!toast) return; const t = setTimeout(dismiss, toast.bad ? 9000 : 5000); return () => clearTimeout(t) }, [toast?.id]) // eslint-disable-line
  return <div className="toasts" role="status">{toast && <div key={toast.id} className={cx('toast', toast.bad && 'bad')}>{toast.text}{toast.undo && canUndo && <button type="button" onClick={undo}>Undo</button>}</div>}</div>
}
/** Month calendar for one day or a range. */
export function Calendar({ from, to, min, max, mark, years, onPick }: { from: string; to?: string; min: string; max: string; mark?: { has: (d: string) => boolean }; years?: boolean; onPick: (d: string) => void }) {
  const [m, setM] = useState(from.slice(0, 7))
  const y = Number(m.slice(0, 4)), mo = Number(m.slice(5)) - 1, first = weekStart(`${m}-01`), end = to ?? from
  const go = (n: number) => setM(iso(y, mo + n, 1).slice(0, 7))
  return <div className="cal">
    <div className="cal-head">{years && <button type="button" className="iconbtn" aria-label="Year before" disabled={y <= Number(min.slice(0, 4))} onClick={() => { const t = iso(y - 1, mo, 1).slice(0, 7); setM(t < min.slice(0, 7) ? min.slice(0, 7) : t) }}><CaretDoubleLeft weight="bold" /></button>}<button type="button" className="iconbtn" aria-label="Month before" disabled={m <= min.slice(0, 7)} onClick={() => go(-1)}><CaretLeft weight="bold" /></button><b>{MONTHS_LONG[mo]} {y}</b><button type="button" className="iconbtn" aria-label="Month after" disabled={m >= max.slice(0, 7)} onClick={() => go(1)}><CaretRight weight="bold" /></button>{years && <button type="button" className="iconbtn" aria-label="Year after" disabled={y >= Number(max.slice(0, 4))} onClick={() => { const t = iso(y + 1, mo, 1).slice(0, 7); setM(t > max.slice(0, 7) ? max.slice(0, 7) : t) }}><CaretDoubleRight weight="bold" /></button>}</div>
    <div className="cal-grid">{[1, 2, 3, 4, 5, 6, 0].map(d => <span key={d} className="dow">{DAYS[d][0]}</span>)}
      {Array.from({ length: 42 }, (_, i) => addDays(first, i)).map(d => <button type="button" key={d} aria-label={short(d)} disabled={d < min || d > max} className={cx(monthOf(d) !== mo && 'other', d >= from && d <= end && 'in', d === from && 'a', d === end && 'z', mark?.has(d) && 'mark')} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>)}</div>
  </div>
}
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><p>{children}</p>{action}</div>
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null), [w, setW] = useState(0)
  useLayoutEffect(() => { const el = ref.current!; const o = new ResizeObserver(() => setW(el.clientWidth)); o.observe(el); setW(el.clientWidth); return () => o.disconnect() }, [])
  return [ref, w]
}
