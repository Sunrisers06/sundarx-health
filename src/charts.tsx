import { useId, useMemo, useState, type ReactNode } from 'react'
import type { Stream } from '../shared/types.ts'
import type { Route } from '../shared/routes.ts'
import { short } from '../shared/dates.ts'
import { useWidth, cx } from './ui.tsx'
import { clock, int, km, pace } from './format.ts'

type P = [number, number]
/** Monotone curve: smooth, and never swings past a real value. */
export function curve(p: P[]) {
  if (p.length < 2) return p.length ? `M${p[0][0]},${p[0][1]}h.01` : ''
  const n = p.length, d: number[] = [], t: number[] = []
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1))
  t[0] = d[0]; t[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) t[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])
  let s = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`
  for (let i = 0; i < n - 1; i++) { const h = (p[i + 1][0] - p[i][0]) / 3; s += `C${(p[i][0] + h).toFixed(1)},${(p[i][1] + t[i] * h).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)},${(p[i + 1][1] - t[i + 1] * h).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}` }
  return s
}
export function ticks(lo: number, hi: number, n = 4) {
  const raw = (hi - lo) / n || 1, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= raw)!
  const out: number[] = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

/** Card trend line. Missing points are skipped, not drawn as zero. */
export function Spark({ values, hue }: { values: (number | null)[]; hue: string }) {
  const id = useId(), xs = values.map((v, i) => [i, v] as const).filter((x): x is readonly [number, number] => x[1] != null)
  if (xs.length < 2) return <div className="spark none" />
  const lo = Math.min(...xs.map(x => x[1])), hi = Math.max(...xs.map(x => x[1])), W = 120, H = 48
  const p = xs.map(([i, v]) => [2 + (i / (values.length - 1)) * (W - 6), H - 10 - ((v - lo) / (hi - lo || 1)) * (H - 16)] as P), line = curve(p)
  return <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden style={{ color: `var(--${hue}-mark)` }}>
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor="currentColor" stopOpacity=".28" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
    <path d={`${line}L${p.at(-1)![0]},${H}L${p[0][0]},${H}Z`} fill={`url(#${id})`} /><path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
  </svg>
}

export function Rings({ outer, inner, children }: { outer: number; inner: number; children: ReactNode }) {
  const arc = (r: number, v: number, c: string) => { const L = 2 * Math.PI * r, x = Math.min(1, Math.max(0, v)); return <><circle cx="80" cy="80" r={r} className="track" />{x > 0.004 && <circle cx="80" cy="80" r={r} stroke={c} strokeDasharray={`${x * L} ${L}`} transform="rotate(-90 80 80)" className="arc" />}</> }
  return <div className="rings"><svg viewBox="0 0 160 160" aria-hidden>{arc(70, outer, 'var(--coral-mark)')}{arc(50, inner, 'var(--blue-mark)')}</svg><div className="rings-mid">{children}</div></div>
}

export interface DotWeek { start: string; done: number; planned: number; now: boolean }
export const DOT = 2.5
/** Each dot is 2.5 km: solid for run, pale for planned. */
export function DotColumns({ weeks }: { weeks: DotWeek[] }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null)
  const show = w && w < 520 ? weeks.slice(5, 21) : weeks
  const max = Math.max(20, ...show.map(x => Math.max(x.done, x.planned))), top = Math.ceil(max / 10) * 10
  const L = 30, cw = (w - L) / show.length, r = Math.min(11, cw * 0.42), dy = r * 2 + 1, H = (top / DOT) * dy, base = H + 10
  const a = at == null ? null : show[at]
  return <div className="chart" ref={ref} onPointerLeave={() => setAt(null)}>
    {w > 0 && <svg width={w} height={base + 26} role="img" aria-label="Weekly distance, done and planned">
      {ticks(0, top, top / 10).map(v => <g key={v}><line x1={L} x2={w} y1={base - (v / DOT) * dy} y2={base - (v / DOT) * dy} className="grid" /><text x={L - 10} y={base - (v / DOT) * dy + 4} textAnchor="end" className="ax">{v}</text></g>)}
      {show.map((x, i) => {
        const cxp = L + cw * (i + 0.5), solid = Math.round(x.done / DOT), all = Math.max(solid, Math.round(x.planned / DOT)), m = x.start.slice(5, 7)
        const label = i === 0 || show[i - 1].start.slice(5, 7) !== m
        return <g key={x.start}>
          {at === i && <rect x={cxp - cw / 2} y={0} width={cw} height={base} rx={cw / 2} className="colhi" />}
          {Array.from({ length: all }, (_, j) => <circle key={j} cx={cxp} cy={base - (j + 0.5) * dy} r={r} className={j < solid ? 'dot on' : 'dot'} />)}
          {x.now && <circle cx={cxp} cy={base + 7} r="2.5" className="nowdot" />}
          {label && cxp + 12 < w && !(i === 0 && show[1]?.start.slice(5, 7) !== m) && <text x={cxp} y={base + 23} textAnchor="middle" className="ax">{short(x.start).split(' ')[1]}</text>}
          <rect x={cxp - cw / 2} y={0} width={cw} height={base + 10} fill="transparent" tabIndex={0} aria-label={`Week of ${short(x.start)}: ${km(x.done)} km run, ${km(x.planned)} km planned`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="hit" />
        </g>
      })}
    </svg>}
    {a && <div className="pop" style={{ left: Math.min(w - 150, Math.max(0, L + cw * (at! + 0.5) - 75)), top: Math.max(0, base - (Math.max(a.done, a.planned) / DOT) * dy - 100) }}><i>Week of {short(a.start)}</i><span><u className="k on" />Run</span><b>{km(a.done)} km</b>{a.planned > 0 && <><span><u className="k" />Planned</span><b>{km(a.planned)} km</b></>}</div>}
  </div>
}

/** Heart rate through one run. Blue under the ceiling, coral over it. */
export function HrTrace({ s, ceil, band }: { s: Stream; ceil: number; band: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null), id = useId().replaceAll(':', '')
  const H = 270, L = 36, B = 26, T = 12
  const pts = useMemo(() => { // light smoothing so single beats do not jitter
    const out: { i: number; t: number; hr: number }[] = []
    s.t.forEach((t, i) => { const win = s.hr.slice(Math.max(0, i - 1), i + 2).filter((x): x is number => x != null); if (win.length) out.push({ i, t, hr: win.reduce((a, b) => a + b, 0) / win.length }) })
    return out
  }, [s])
  if (pts.length < 5) return <div className="empty"><p>This run has no heart-rate recording.</p></div>
  const end = pts.at(-1)!.t, lo = Math.min(ceil - 40, Math.floor((Math.min(...pts.map(p => p.hr)) - 4) / 10) * 10), hi = Math.max(ceil + 15, Math.ceil((Math.max(...pts.map(p => p.hr)) + 4) / 10) * 10)
  const x = (t: number) => L + (t / end) * (w - L - 4), y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const line = 'M' + pts.map(p => `${x(p.t).toFixed(1)},${y(p.hr).toFixed(1)}`).join('L'), area = `${line}L${x(end)},${y(lo)}L${x(pts[0].t)},${y(lo)}Z`
  const step = [2, 5, 10, 15, 20, 30].find(m => end / 60 / m <= (w < 500 ? 5 : 9)) ?? 60, p = at == null ? null : pts[at]
  const move = (e: React.PointerEvent) => { const t = ((e.clientX - ref.current!.getBoundingClientRect().left - L) / (w - L - 4)) * end; let b = 0; pts.forEach((q, i) => { if (Math.abs(q.t - t) < Math.abs(pts[b].t - t)) b = i }); setAt(b) }
  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={`Heart rate through the run against a ceiling of ${ceil}. Use the arrow keys to read values.`} onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
    onKeyDown={e => { const d = e.key === 'ArrowRight' ? 6 : e.key === 'ArrowLeft' ? -6 : 0; if (d) { e.preventDefault(); setAt(v => Math.min(pts.length - 1, Math.max(0, (v ?? 0) + d))) } }}>
    {w > 0 && <svg width={w} height={H}>
      <defs><clipPath id={id + 'o'}><rect x="0" y="0" width={w} height={y(ceil)} /></clipPath><clipPath id={id + 'u'}><rect x="0" y={y(ceil)} width={w} height={H} /></clipPath>
        <linearGradient id={id + 'b'} x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--blue-mark)" stopOpacity=".22" /><stop offset="1" stopColor="var(--blue-mark)" stopOpacity="0" /></linearGradient></defs>
      {ticks(lo, hi, 5).map(v => <g key={v}><line x1={L} x2={w} y1={y(v)} y2={y(v)} className="grid" />{Math.abs(y(v) - y(ceil)) > 10 && <text x={L - 8} y={y(v) + 4} textAnchor="end" className="ax">{v}</text>}</g>)}
      <rect x={L} width={w - L} y={y(ceil)} height={y(ceil - band) - y(ceil)} className="bandfill" />
      <g clipPath={`url(#${id}u)`}><path d={area} fill={`url(#${id}b)`} /><path d={line} className="hr under" /></g>
      <g clipPath={`url(#${id}o)`}><path d={`${line}L${x(end)},${y(ceil)}L${x(pts[0].t)},${y(ceil)}Z`} className="hr-over-fill" /><path d={line} className="hr over" /></g>
      <line x1={L} x2={w} y1={y(ceil)} y2={y(ceil)} className="refline" /><text x={L - 8} y={y(ceil) + 4} textAnchor="end" className="ax strong">{ceil}</text>
      {Array.from({ length: Math.floor(end / 60 / step) + 1 }, (_, i) => <text key={i} x={x(i * step * 60)} y={H - 6} textAnchor={i ? 'middle' : 'start'} className="ax">{i * step}{i === 0 ? ' min' : ''}</text>)}
      {p && <g><line x1={x(p.t)} x2={x(p.t)} y1={T} y2={H - B} className="cross" /><circle cx={x(p.t)} cy={y(p.hr)} r="5" className={p.hr > ceil ? 'pt over' : 'pt under'} /></g>}
    </svg>}
    {p && <div className="pop" style={{ left: Math.min(w - 140, Math.max(0, x(p.t) + 14 > w - 140 ? x(p.t) - 150 : x(p.t) + 14)), top: 8 }}><i>{clock(p.t)}</i><b>{Math.round(p.hr)} bpm</b><span>{km(s.dist[p.i] / 1000)} km{s.v[p.i] > 0.8 ? `, ${pace(1000 / s.v[p.i])} /km` : ''}</span></div>}
  </div>
}

export interface Pt { d: string; v: number | null }
/** Line over time with your normal range behind it. Gaps stay gaps. */
export function RangeLine({ pts, normal, hue, fmt, invert, maxGap = 4 }: { pts: Pt[]; normal: { lo: number; hi: number } | null; hue: string; fmt: (v: number) => string; invert?: boolean; maxGap?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null)
  const known = pts.map((p, i) => ({ ...p, i })).filter((p): p is { d: string; v: number; i: number } => p.v != null)
  if (known.length < 2) return <div ref={ref} className="empty small"><p>Not enough readings in this period.</p></div>
  const vs = [...known.map(p => p.v), ...(normal ? [normal.lo, normal.hi] : [])], a = Math.min(...vs), b = Math.max(...vs), pad = (b - a) * 0.12 || 1, lo = a - pad, hi = b + pad
  const H = 170, L = 44, B = 24, T = 8, x = (i: number) => L + 4 + (i / (pts.length - 1)) * (w - L - 12), y = (v: number) => { const f = (v - lo) / (hi - lo); return T + (invert ? f : 1 - f) * (H - T - B) }
  const segs: P[][] = []; known.forEach((p, k) => { if (!k || p.i - known[k - 1].i > maxGap) segs.push([]); segs.at(-1)!.push([x(p.i), y(p.v)]) })
  const p = at == null ? null : known[at], n = w < 420 ? 3 : 5
  const move = (e: React.PointerEvent) => { const px = e.clientX - ref.current!.getBoundingClientRect().left; let m = 0; known.forEach((q, k) => { if (Math.abs(x(q.i) - px) < Math.abs(x(known[m].i) - px)) m = k }); setAt(m) }
  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={`${known.length} readings, latest ${fmt(known.at(-1)!.v)}. Use the arrow keys to read values.`} onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
    onKeyDown={e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setAt(v => Math.min(known.length - 1, Math.max(0, (v ?? known.length - 1) + d))) } }}>
    {w > 0 && <svg width={w} height={H} style={{ color: `var(--${hue}-mark)` }}>
      {ticks(lo, hi, 3).map(v => <g key={v}><line x1={L} x2={w} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end" className="ax">{fmt(v)}</text></g>)}
      {normal && <rect x={L} width={w - L} y={Math.min(y(normal.hi), y(normal.lo))} height={Math.max(2, Math.abs(y(normal.lo) - y(normal.hi)))} className="normal" />}
      {segs.map((s, i) => <path key={i} d={curve(s)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />)}
      {known.length <= 45 && known.map(q => <circle key={q.d} cx={x(q.i)} cy={y(q.v)} r="3.5" fill="currentColor" className="ringed" />)}
      {Array.from({ length: n }, (_, i) => { const k = Math.round((i / (n - 1)) * (pts.length - 1)); return <text key={i} x={x(k)} y={H - 5} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="ax">{short(pts[k].d)}</text> })}
      {p && <g><line x1={x(p.i)} x2={x(p.i)} y1={T} y2={H - B} className="cross" /><circle cx={x(p.i)} cy={y(p.v)} r="5" fill="currentColor" className="ringed" /></g>}
    </svg>}
    {p && <div className="pop" style={{ left: x(p.i) + 130 > w ? x(p.i) - 126 : x(p.i) + 12, top: 4 }}><i>{short(p.d)}</i><b>{fmt(p.v)}</b></div>}
  </div>
}

/** Nightly sleep as soft bars with a dot on top, as in the reference. */
export function SleepBars({ nights, goal }: { nights: Pt[]; goal: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState<number | null>(null), id = useId()
  const H = 230, L = 34, B = 26, T = 14, top = Math.max(9, goal + 1, ...nights.map(n => (n.v ?? 0) / 3600 + 0.5)), cw = (w - L) / nights.length, bw = Math.min(24, cw * 0.62), y = (h: number) => T + (1 - h / top) * (H - T - B), p = at == null ? null : nights[at]
  return <div className="chart" ref={ref} onPointerLeave={() => setAt(null)}>{w > 0 && <svg width={w} height={H} role="img" aria-label={`Sleep per night against ${goal} hours`}>
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--coral-mark)" /><stop offset="1" stopColor="var(--coral-mark)" stopOpacity=".12" /></linearGradient></defs>
    {[0, 3, 6, 9].map(h => <g key={h}><line x1={L} x2={w} y1={y(h)} y2={y(h)} className="grid" /><text x={L - 8} y={y(h) + 4} textAnchor="end" className="ax">{h}h</text></g>)}
    {nights.map((n, i) => { const cxp = L + cw * (i + 0.5), h = (n.v ?? 0) / 3600; return <g key={n.d}>
      <rect x={cxp - bw / 2} y={y(top)} width={bw} height={y(0) - y(top)} rx={bw / 2.4} className={cx('sleeptrack', at === i && 'hi')} />
      {n.v ? <><path d={`M${cxp - bw / 2},${y(0)}V${y(h) + 5}q0,-5 5,-5h${bw - 10}q5,0 5,5V${y(0)}Z`} fill={`url(#${id})`} />{bw > 9 && <circle cx={cxp} cy={y(h)} r="4.5" className="sleepdot" />}</> : null}
      {(i % Math.ceil(nights.length / (w < 480 ? 4 : 8)) === 0) && <text x={cxp} y={H - 6} textAnchor={i ? 'middle' : 'start'} className="ax">{short(n.d)}</text>}
      <rect x={cxp - cw / 2} y={0} width={cw} height={H - B} fill="transparent" onPointerEnter={() => setAt(i)} /></g> })}
    <line x1={L} x2={w} y1={y(goal)} y2={y(goal)} className="refline" /></svg>}
    {p && <div className="pop" style={{ left: Math.min(w - 120, Math.max(0, L + cw * (at! + 0.5) - 60)), top: 0 }}><i>{short(p.d)}</i><b>{p.v ? `${Math.floor(p.v / 3600)}h ${String(Math.round((p.v % 3600) / 60)).padStart(2, '0')}m` : 'Not recorded'}</b></div>}
  </div>
}

/** The journey as an elevation profile; the part you have run is coloured in. */
export function Journey({ route, done, small }: { route: Route; done: number; small?: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>(), id = useId().replaceAll(':', '')
  const H = small ? 128 : 300, end = route.marks.at(-1)!.km, pad = small ? 10 : 34, T = small ? 26 : 74, B = small ? 8 : 48
  const top = Math.max(...route.marks.map(m => m.alt)), x = (k: number) => pad + (k / end) * (w - pad * 2), y = (a: number) => T + (1 - a / top) * (H - T - B - 20)
  const pts = route.marks.map(m => [x(m.km), y(m.alt)] as P), line = curve(pts), ground = `M0,${H}V${pts[0][1]}H${pts[0][0]}${line.slice(line.indexOf('C'))}H${w}V${H}Z`, at = Math.min(done, end)
  let i = route.marks.findIndex(m => m.km > at); if (i < 0) i = route.marks.length - 1; i = Math.max(1, i)
  const m0 = route.marks[i - 1], m1 = route.marks[i], f = (at - m0.km) / (m1.km - m0.km), e = f * f * (3 - 2 * f), me: P = [x(at), y(m0.alt + (m1.alt - m0.alt) * e)]
  const ridge = (dy: number, k: number, seed: number) => curve(Array.from({ length: 9 }, (_, j) => [(j / 8) * w, T + dy + Math.sin(j * 1.9 + seed) * k + Math.cos(j * 3.1 + seed) * k * 0.5] as P)) + `L${w},${H}L0,${H}Z`
  let last = -999
  return <div className={cx('journey', small && 'small')} ref={ref}>{w > 0 && <svg width={w} height={H} role="img" aria-label={`${route.name}: ${km(at)} of ${int(end)} km`}>
    <defs><clipPath id={id + 'c'}><rect x="0" y="0" width={me[0]} height={H} /></clipPath>
      <linearGradient id={id + 's'} x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--sky1)" /><stop offset="1" stopColor="var(--sky2)" /></linearGradient>
      <linearGradient id={id + 'm'} x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--hill1)" /><stop offset="1" stopColor="var(--hill2)" /></linearGradient>
      <linearGradient id={id + 'd'} x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--coral-mark)" /><stop offset="1" stopColor="var(--coral)" stopOpacity=".55" /></linearGradient></defs>
    <rect width={w} height={H} fill={`url(#${id}s)`} /><circle cx={w * 0.8} cy={small ? 26 : 56} r={small ? 13 : 28} className="sun" />
    <path d={ridge(small ? 14 : 44, small ? 8 : 24, 1)} className="far" /><path d={ridge(small ? 34 : 100, small ? 7 : 20, 4)} className="mid" />
    <path d={ground} fill={`url(#${id}m)`} />
    {at > 0 && <g clipPath={`url(#${id}c)`}><path d={ground} fill={`url(#${id}d)`} /></g>}
    <path d={line} className="trail" />
    {route.marks.map((m, j) => { const X = x(m.km), Y = y(m.alt), z = j === route.marks.length - 1, fits = !small && (z || (X - last > 72 && x(end) - X > 90)); if (fits) last = j ? X : X + 44; return <g key={m.name} data-tip={small ? undefined : `${m.name}\n${int(m.km)} km, ${int(m.alt)} m. ${m.note}`}>{!small && <circle cx={X} cy={Y} r="14" fill="transparent" />}<circle cx={X} cy={Y} r={small ? 2.5 : 5} className={cx('mark', m.km <= at && 'got')} />{fits && <text x={X} y={H - 14} textAnchor={j === 0 ? 'start' : z ? 'end' : 'middle'} className="jl">{m.name}</text>}</g> })}
    <g className="me" transform={`translate(${me[0]},${me[1]})`}><path d={small ? 'M0,-3C-6,-10 -8,-13 -8,-17a8,8 0 1 1 16,0c0,4 -2,7 -8,14Z' : 'M0,-6C-11,-19 -15,-25 -15,-33a15,15 0 1 1 30,0c0,8 -4,14 -15,27Z'} /><circle cy={small ? -17 : -33} r={small ? 3 : 6} /></g>
  </svg>}</div>
}
