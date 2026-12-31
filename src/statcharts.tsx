import { useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { MONTHS, short } from '../shared/dates.ts'
import { curve, ticks } from './charts.tsx'
import { cx, useWidth } from './ui.tsx'

/* Charts of the Statistics page. One value axis each, a crosshair with a card, and arrow keys. */
type P = [number, number]
const paint = (h: string) => (h === 'grey' ? 'var(--muted)' : `var(--${h}-mark)`)
export const dateLong = (d: string) => `${short(d)} ${d.slice(0, 4)}`

/** Month or year starts, as many as fit. */
function dateTicks(dates: string[], room: number): { i: number; text: string }[] {
  const starts = dates.map((d, i) => ({ d, i })).filter(({ d, i }) => i === 0 || d.slice(0, 7) !== dates[i - 1].slice(0, 7)).slice(dates.length > 45 ? 1 : 0)
  if (dates.length <= 45 && dates[0].slice(8) !== '01') return Array.from({ length: Math.min(5, room) }, (_, k) => Math.round((k / (Math.min(5, room) - 1)) * (dates.length - 1))).map(i => ({ i, text: short(dates[i]) }))
  for (const step of [1, 2, 3, 6]) { const xs = starts.filter(x => (Number(x.d.slice(5, 7)) - 1) % step === 0); if (xs.length <= room) return xs.map(x => { const m = Number(x.d.slice(5, 7)) - 1; return { i: x.i, text: m === 0 ? x.d.slice(0, 4) : MONTHS[m] } }) }
  const years = starts.filter(x => x.d.slice(5, 7) === '01'), every = Math.ceil(years.length / room)
  return years.filter((_, k) => k % every === 0).map(x => ({ i: x.i, text: x.d.slice(0, 4) }))
}
const paceTicks = (lo: number, hi: number, n: number) => { const step = [5, 10, 15, 30, 60, 120, 300].find(s => (hi - lo) / s <= n) ?? 600, out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v); return out }

export interface Series { name: string; hue: string; v?: (number | null)[]; pts?: { i: number; v: number }[]; gap?: number; as?: 'line' | 'bars' | 'area'; dash?: boolean; fmt?: (v: number) => string }
export interface Panel { h: number; series: Series[]; fmt: (v: number) => string; title?: string; zero?: boolean; invert?: boolean; pace?: boolean; refs?: { v: number; text: string; left?: boolean }[]; lo?: number; hi?: number }

/** One or more panels above each other on the same dates. `ticksAt` replaces the dates below, for charts over beats or minutes. `mark` draws an upright line. */
export function TimeChart({ dates, panels, label, when = dateLong, ticksAt, mark, none = 'Not enough runs in this period.' }: { none?: string; dates: string[]; panels: Panel[]; label: string; when?: (d: string) => string; ticksAt?: { i: number; text: string }[]; mark?: { i: number; text: string } }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null)
  const L = 46, R = 8, x = (i: number) => L + 6 + (i / Math.max(1, dates.length - 1)) * (w - L - R - 6)
  const known = useMemo(() => { const s = new Set<number>(); for (const p of panels) for (const q of p.series) { q.v?.forEach((v, i) => v != null && s.add(i)); q.pts?.forEach(o => s.add(o.i)) } return [...s].sort((a, b) => a - b) }, [panels])
  const geo = useMemo(() => {
    let top = 0
    return panels.map(p => {
      const vs = p.series.flatMap(s => [...(s.v ?? []), ...(s.pts?.map(o => o.v) ?? [])]).filter((v): v is number => v != null), a = Math.min(...vs, ...(p.zero ? [0] : [])), b = Math.max(...vs, ...(p.zero ? [0] : [])), pad = (b - a) * 0.1 || 1
      const lo = p.lo ?? (p.zero && a >= 0 ? 0 : a - pad), hi = p.hi ?? (p.zero && b <= 0 ? 0 : b + pad), y0 = top + (p.title ? 24 : 8), y1 = top + p.h; top = y1 + 10
      return { lo, hi, y0, y1, y: (v: number) => { const f = (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo); return y0 + (p.invert ? f : 1 - f) * (y1 - y0) } }
    })
  }, [panels])
  const H = geo.at(-1)!.y1 + 26, bottom = geo.at(-1)!.y1
  const still = useMemo(() => w > 0 && known.length > 1 && <>
    {panels.map((p, k) => { const g = geo[k], n = Math.max(2, Math.round((g.y1 - g.y0) / 46)); return <g key={k}>
      {(p.pace ? paceTicks(g.lo, g.hi, n) : ticks(g.lo, g.hi, n)).map(v => <g key={v}><line x1={L} x2={w} y1={g.y(v)} y2={g.y(v)} className="grid" /><text x={L - 8} y={g.y(v) + 4} textAnchor="end" className="ax">{p.fmt(v + 0)}</text></g>)}
      {p.title && <text x={L} y={g.y0 - 11} className="ax strong">{p.title}</text>}
      {p.refs?.map(r => <g key={r.text}><line x1={L} x2={w} y1={g.y(r.v)} y2={g.y(r.v)} className="refline" /><text x={r.left ? L + 4 : w - 4} y={g.y(r.v) - 6} textAnchor={r.left ? 'start' : 'end'} className="ax">{r.text}</text></g>)}
      {p.series.map(s => { const c = paint(s.hue)
        if (s.pts) return <path key={s.name} d={s.pts.map(o => `M${x(o.i).toFixed(1)},${g.y(o.v).toFixed(1)}h.01`).join('')} stroke={c} strokeWidth={s.pts.length > 250 ? 5 : 7} strokeLinecap="round" opacity=".5" />
        const v = s.v!
        if (s.as === 'bars') { const bw = Math.max(1.5, Math.min(14, (w - L - R) / v.length - 2)); return <path key={s.name} d={v.map((q, i) => (q ? `M${x(i).toFixed(1)},${g.y(0)}V${g.y(q).toFixed(1)}` : '')).join('')} stroke={c} strokeWidth={bw} opacity=".75" /> }
        const seg: P[][] = []; let prev = -1; v.forEach((q, i) => { if (q == null) return; if (prev < 0 || i - prev > (s.gap ?? 1)) seg.push([]); seg.at(-1)!.push([x(i), g.y(q)]); prev = i })
        const few = v.length <= 61, draw = s.dash ? (q: P[]) => 'M' + q.map(o => `${o[0].toFixed(1)},${o[1].toFixed(1)}`).join('L') : curve
        return <g key={s.name}>{seg.map((q, i) => <g key={i}>{s.as === 'area' && q.length > 1 && <path d={`${curve(q)}L${q.at(-1)![0]},${g.y(0)}L${q[0][0]},${g.y(0)}Z`} fill={c} opacity=".16" />}<path d={q.length > 1 ? draw(q) : undefined} fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.dash ? '5 5' : undefined} />{(few || q.length === 1) && q.map((o, j) => <circle key={j} cx={o[0]} cy={o[1]} r={few ? 4 : 2.5} fill={c} className="ringed" />)}</g>)}</g> })}
    </g> })}
    {mark && <g><line x1={x(mark.i)} x2={x(mark.i)} y1={geo[0].y0} y2={bottom} className="refline" /><text x={x(mark.i) + 6} y={bottom - 8} className="ax">{mark.text}</text></g>}
    {(ticksAt ?? dateTicks(dates, Math.max(2, Math.floor((w - L) / 74)))).filter(t => x(t.i) < w - 6).map(t => <text key={t.i} x={Math.min(w - 16, x(t.i))} y={bottom + 20} textAnchor={t.i === 0 ? 'start' : 'middle'} className="ax">{t.text}</text>)}
  </>, [w, panels, dates]) // eslint-disable-line
  if (known.length < 2) return <div ref={ref} className="empty small"><p>{none}</p></div>
  const near = (px: number) => { let lo = 0, hi = known.length - 1; const i = ((px - L - 6) / (w - L - R - 6)) * (dates.length - 1); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (known[m] < i) lo = m; else hi = m } return Math.abs(known[lo] - i) <= Math.abs(known[hi] - i) ? lo : hi }
  const i = at == null ? null : known[Math.min(at, known.length - 1)], jump = Math.max(1, Math.round(known.length / 80))
  const key = (e: KeyboardEvent) => { const n = e.key === 'ArrowRight' ? jump : e.key === 'ArrowLeft' ? -jump : 0; if (n) { e.preventDefault(); setAt(v => Math.min(known.length - 1, Math.max(0, (v ?? known.length - 1) + n))) } }
  const rows = i == null ? [] : panels.flatMap((p, k) => p.series.flatMap(s => (s.pts ? s.pts.filter(o => o.i === i).map(o => o.v) : s.v![i] != null ? [s.v![i]!] : []).map(v => ({ s, v, y: geo[k].y(v), text: (s.fmt ?? p.fmt)(v) }))))
  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={`${label}. Use the arrow keys to read values.`} onPointerMove={(e: PointerEvent) => setAt(near(e.clientX - ref.current!.getBoundingClientRect().left))} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
    {w > 0 && <svg width={w} height={H}>{still}{i != null && <g><line x1={x(i)} x2={x(i)} y1={geo[0].y0} y2={bottom} className="cross" />{rows.map((r, k) => r.s.as !== 'bars' && <circle key={k} cx={x(i)} cy={r.y} r="5" fill={paint(r.s.hue)} className="ringed" />)}</g>}</svg>}
    {i != null && <Pop x={x(i)} w={w} title={when(dates[i])} rows={rows.map(r => [r.s.name, r.text, r.s.hue])} />}
  </div>
}
function Pop({ x, w, title, rows, top = 4 }: { x: number; w: number; title: string; rows: [string, string, string?][]; top?: number }) {
  const right = x < w / 2
  return <div className="pop stpop" style={{ top, ...(right ? { left: x + 14 } : { right: w - x + 14 }) }}><i>{title}</i>{rows.map(([a, b, h], k) => <div key={k}><span>{h && <u className="k" style={{ background: paint(h) }} />}{a}</span><b>{b}</b></div>)}</div>
}

export interface Col { key: string; v: number; tick?: string; title: string; rows: [string, string][]; hot?: boolean }
/** Upright bars. `need` draws a dashed line of the value each bar would have to reach. */
export function Columns({ items, fmt, label, h = 210, hue = 'coral', need, needName }: { items: Col[]; fmt: (v: number) => string; label: string; h?: number; hue?: string; need?: number[]; needName?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null)
  const L = 40, top = Math.max(1, ...items.map(o => o.v)) * 1.06, cw = (w - L) / Math.max(1, items.length), bw = Math.max(2, Math.min(28, cw - 2)), y = (v: number) => 8 + (1 - Math.min(1, v / top)) * (h - 8), xs = (i: number) => L + cw * (i + 0.5)
  if (!items.some(o => o.v > 0)) return <div ref={ref} className="empty small"><p>Nothing recorded in this period.</p></div>
  const a = at == null ? null : items[at]; let last = -99
  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={`${label}. Use the arrow keys to read values.`} onPointerMove={e => setAt(Math.min(items.length - 1, Math.max(0, Math.floor((e.clientX - ref.current!.getBoundingClientRect().left - L) / cw))))} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
    onKeyDown={e => { const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (n) { e.preventDefault(); setAt(v => Math.min(items.length - 1, Math.max(0, (v ?? items.length) + n))) } }}>
    {w > 0 && <svg width={w} height={h + 26}>
      {ticks(0, top, 4).map(v => <g key={v}><line x1={L} x2={w} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end" className="ax">{fmt(v + 0)}</text></g>)}
      {items.map((o, i) => { const t = o.v > 0 ? Math.min(y(o.v), h - 2) : h, r = Math.min(4, bw / 2, h - t), show = o.tick && xs(i) - last > 9 + o.tick.length * 6.6; if (show) last = xs(i)
        return <g key={o.key}>{at === i && <rect x={xs(i) - cw / 2} y={0} width={cw} height={h} rx={Math.min(6, cw / 2)} className="colhi" />}{o.v > 0 && <path d={`M${xs(i) - bw / 2},${h}V${t + r}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}V${h}Z`} fill={paint(hue)} opacity={at === i || o.hot || !items.some(q => q.hot) ? 1 : 0.5} />}{show && <text x={xs(i)} y={h + 20} textAnchor="middle" className="ax">{o.tick}</text>}</g> })}
      {need && <path d={'M' + need.map((v, i) => [v, i]).filter(([v]) => v <= top).map(([v, i]) => `${xs(i)},${y(v)}`).join('L')} className="refline" fill="none" />}
    </svg>}
    {a && <Pop x={xs(at!)} w={w} title={a.title} rows={[...a.rows, ...(need && needName ? [[needName, fmt(need[at!])] as [string, string]] : [])]} />}
  </div>
}

export interface Pile { key: string; tick?: string; title: string; parts: number[]; rows?: [string, string][] }
/** Upright bars in parts, the first part at the bottom. `aim` = dashed line for what the first part should reach. */
export function Stack({ items, hues, names, fmt, label, aim, aimName, h = 230 }: { items: Pile[]; hues: string[]; names: string[]; fmt: (v: number) => string; label: string; aim?: number; aimName?: string; h?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null), all = (o: Pile) => o.parts.reduce((a, b) => a + b, 0)
  const L = 40, top = Math.max(1, aim ?? 0, ...items.map(all)) * 1.06, cw = (w - L) / Math.max(1, items.length), bw = Math.max(2, Math.min(28, cw - 3)), y = (v: number) => 8 + (1 - v / top) * (h - 8), xs = (i: number) => L + cw * (i + 0.5)
  if (!items.some(o => all(o) > 0)) return <div ref={ref} className="empty small"><p>Nothing recorded in this period.</p></div>
  const a = at == null ? null : items[at]; let last = -99
  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={`${label}. Use the arrow keys to read values.`} onPointerMove={e => setAt(Math.min(items.length - 1, Math.max(0, Math.floor((e.clientX - ref.current!.getBoundingClientRect().left - L) / cw))))} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
    onKeyDown={e => { const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (n) { e.preventDefault(); setAt(v => Math.min(items.length - 1, Math.max(0, (v ?? items.length) + n))) } }}>
    {w > 0 && <svg width={w} height={h + 26}>
      {ticks(0, top, 4).map(v => <g key={v}><line x1={L} x2={w} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end" className="ax">{fmt(v + 0)}</text></g>)}
      {items.map((o, i) => { let from = 0; const show = o.tick && xs(i) - last > 9 + o.tick.length * 6.6; if (show) last = xs(i)
        return <g key={o.key}>{at === i && <rect x={xs(i) - cw / 2} y={0} width={cw} height={h} rx={Math.min(6, cw / 2)} className="colhi" />}{o.parts.map((v, k) => { const y1 = y(from), y0 = y(from += v), gap = k ? 1.5 : 0; return y1 - y0 - gap > 0.5 && <rect key={k} x={xs(i) - bw / 2} y={y0} width={bw} height={y1 - y0 - gap} rx={Math.min(3, (y1 - y0 - gap) / 2, bw / 2)} fill={paint(hues[k])} /> })}{show && <text x={xs(i)} y={h + 20} textAnchor="middle" className="ax">{o.tick}</text>}</g> })}
      {aim != null && <g><line x1={L} x2={w} y1={y(aim)} y2={y(aim)} className="refline" /><text x={L + 4} y={y(aim) - 6} className="ax">{aimName}</text></g>}
    </svg>}
    {a && <Pop x={xs(at!)} w={w} title={a.title} rows={[...names.map((n, k): [string, string, string] => [n, fmt(a.parts[k]), hues[k]]), ...(a.rows ?? [])]} />}
  </div>
}

/** Kilometres through the year, one line a year. Two years are lit, the others stay grey. */
export function YearCurves({ curves, main, other, onPick }: { curves: { y: number; v: number[] }[]; main: number; other: number; onPick: (y: number) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null), h = 300, L = 46, R = 46
  const top = Math.max(1, ...curves.map(c => c.v.at(-1) ?? 0)) * 1.04, x = (i: number) => L + (i / 365) * (w - L - R), y = (v: number) => 8 + (1 - v / top) * (h - 8), hue = (q: number) => (q === main ? 'var(--coral-mark)' : q === other ? 'var(--blue-mark)' : 'var(--rail)')
  const lines = useMemo(() => w > 0 && [...curves].sort((a, b) => Number(a.y === other) - Number(b.y === other) || Number(a.y === main) - Number(b.y === main)).map(c => <path key={c.y} d={'M' + c.v.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L')} fill="none" stroke={hue(c.y)} strokeWidth={c.y === main || c.y === other ? 2.6 : 1.6} strokeLinejoin="round" />), [w, curves, main, other]) // eslint-disable-line
  // Year names at the line ends, pushed apart when they would touch.
  const ends = curves.map(c => ({ y: c.y, at: y(c.v.at(-1) ?? 0), x: x(c.v.length - 1) })).sort((a, b) => b.at - a.at); ends.forEach((e, i) => { if (i && ends[i - 1].at - e.at < 14) e.at = ends[i - 1].at - 14 })
  const pair = curves.filter(c => c.y === main || c.y === other).sort((a, b) => Number(b.y === main) - Number(a.y === main)), day = (i: number) => short(new Date(Date.UTC(2028, 0, 1 + i)).toISOString().slice(0, 10))
  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={`Kilometres through ${main} and ${other}. Use the arrow keys to read values.`} onPointerMove={e => setAt(Math.min(365, Math.max(0, Math.round(((e.clientX - ref.current!.getBoundingClientRect().left - L) / (w - L - R)) * 365))))} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
    onKeyDown={e => { const n = e.key === 'ArrowRight' ? 7 : e.key === 'ArrowLeft' ? -7 : 0; if (n) { e.preventDefault(); setAt(v => Math.min(365, Math.max(0, (v ?? 365) + n))) } }}>
    {w > 0 && <svg width={w} height={h + 26}>
      {ticks(0, top, 5).map(v => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end" className="ax">{(v + 0).toLocaleString('en')}</text></g>)}
      {MONTHS.map((m, i) => (w > 560 || i % 3 === 0) && <text key={m} x={x(i * 30.44)} y={h + 20} className="ax">{m}</text>)}{lines}
      {ends.map(e => <text key={e.y} x={w - R + 7} y={e.at + 4} className={cx('ax pick', (e.y === main || e.y === other) && 'strong')} onClick={() => onPick(e.y)}>{e.y}</text>)}
      {at != null && <g><line x1={x(at)} x2={x(at)} y1={8} y2={h} className="cross" />{pair.map(c => at < c.v.length && <circle key={c.y} cx={x(at)} cy={y(c.v[at])} r="5" fill={hue(c.y)} className="ringed" />)}</g>}
    </svg>}
    {at != null && <Pop x={x(at)} w={w} title={day(at)} rows={pair.map(c => [String(c.y), at < c.v.length ? `${Math.round(c.v[at]).toLocaleString('en')} km` : '—', c.y === main ? 'coral' : 'blue'])} />}
  </div>
}

export interface Dot { id: number; x: number; y: number; hot: boolean; title: string; rows: [string, string][] }
/** Pace against heart rate, faster at the top. The nearest run answers, a click opens it. */
export function Scatter({ dots, fx, fy, xName, onOpen }: { dots: Dot[]; fx: (v: number) => string; fy: (v: number) => string; xName: string; onOpen: (id: number) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null), h = 320, L = 46
  const X = dots.map(d => d.x), Y = dots.map(d => d.y), x0 = Math.min(...X) - 2, x1 = Math.max(...X) + 2, y0 = Math.min(...Y) - 8, y1 = Math.max(...Y) + 8
  const px = (v: number) => L + 6 + ((v - x0) / (x1 - x0)) * (w - L - 14), py = (v: number) => 8 + ((v - y0) / (y1 - y0)) * (h - 8)
  const still = useMemo(() => w > 0 && dots.length > 1 && <>{paceTicks(y0, y1, 6).map(v => <g key={v}><line x1={L} x2={w} y1={py(v)} y2={py(v)} className="grid" /><text x={L - 8} y={py(v) + 4} textAnchor="end" className="ax">{fy(v)}</text></g>)}{ticks(x0, x1, w < 500 ? 4 : 8).map(v => <text key={v} x={px(v)} y={h + 20} textAnchor="middle" className="ax">{fx(v)}</text>)}<text x={w - 2} y={h - 6} textAnchor="end" className="ax">{xName}</text>
    {[false, true].map(hot => <path key={String(hot)} d={dots.filter(d => d.hot === hot).map(d => `M${px(d.x).toFixed(1)},${py(d.y).toFixed(1)}h.01`).join('')} stroke={hot ? 'var(--coral-mark)' : 'var(--blue-mark)'} strokeWidth={hot ? 9 : 7} strokeLinecap="round" opacity={hot ? 0.9 : 0.32} />)}</>, [w, dots]) // eslint-disable-line
  if (dots.length < 2) return <div ref={ref} className="empty small"><p>Not enough runs with a heart rate.</p></div>
  const near = (e: { clientX: number; clientY: number }) => { const r = ref.current!.getBoundingClientRect(), a = e.clientX - r.left, b = e.clientY - r.top; let m = -1, best = 900; dots.forEach((d, i) => { const q = (px(d.x) - a) ** 2 + (py(d.y) - b) ** 2; if (q < best) { best = q; m = i } }); return m < 0 ? null : m }
  const d = at == null ? null : dots[at]
  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={`${dots.length} runs, pace against heart rate. Use the arrow keys to read runs and Enter to open one.`} style={{ cursor: d ? 'pointer' : undefined }} onPointerMove={e => setAt(near(e))} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onClick={e => { const m = near(e); if (m != null) onOpen(dots[m].id) }}
    onKeyDown={e => { const n = e.key === 'ArrowRight' ? -1 : e.key === 'ArrowLeft' ? 1 : 0; if (n) { e.preventDefault(); setAt(v => Math.min(dots.length - 1, Math.max(0, (v ?? -1) + n))) } if (e.key === 'Enter' && d) onOpen(d.id) }}>
    {w > 0 && <svg width={w} height={h + 26}>{still}{d && <circle cx={px(d.x)} cy={py(d.y)} r="7" fill={d.hot ? 'var(--coral-mark)' : 'var(--blue-mark)'} className="ringed" />}</svg>}
    {d && <Pop x={px(d.x)} w={w} title={d.title} rows={d.rows} top={Math.min(h - 90, Math.max(0, py(d.y) - 40))} />}
  </div>
}

/** Named rows with a slim bar: zones, places, distances. */
/** `over` = share of the bar's end that is drawn in coral. */
export function BarRows({ rows, hue = 'coral' }: { rows: { key: string; name: ReactNode; part: number; value: string; sub?: string; hue?: string; over?: number; tip?: string }[]; hue?: string }) {
  const top = Math.max(...rows.map(r => r.part), 0.0001)
  return <ul className="barrows">{rows.map(r => <li key={r.key} data-tip={r.tip} tabIndex={r.tip ? 0 : undefined}><span>{r.name}</span><i><em style={{ width: `${(r.part / top) * 100}%`, background: r.over && r.over < 1 ? `linear-gradient(90deg, ${paint(r.hue ?? hue)} ${(1 - r.over) * 100}%, ${paint('coral')} 0)` : paint(r.hue ?? hue) }} /></i><b>{r.value}</b>{r.sub !== undefined && <small>{r.sub}</small>}</li>)}</ul>
}
/** Shade of one hue for a heat cell, light to strong. */
export const heat = (share: number, hue = 'coral') => (share <= 0 ? undefined : { background: `color-mix(in srgb, ${paint(hue)} ${Math.round(12 + share * 78)}%, var(--card))`, color: share > 0.55 ? 'var(--onhue)' : undefined })
