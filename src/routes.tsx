import { useMemo, useState } from 'react'
import { ArrowRight } from '@phosphor-icons/react'
import type { Activity } from '../shared/types.ts'
import { addDays, range, short } from '../shared/dates.ts'
import { dateOf } from '../shared/maf.ts'
import { beats, cells, changeOn, routes, type RouteGroup, type Side } from '../shared/routematch.ts'
import { useApp } from './store.tsx'
import { Btn, Card, cx } from './ui.tsx'
import { int, km, pace } from './format.ts'
import { dateLong, TimeChart, type Panel } from './statcharts.tsx'
import { useTracks } from './tracks.ts'
import { go } from './shell.tsx'

const kept = new WeakMap<Activity[], RouteGroup[]>()
/** Grouping 650 runs takes a moment on a phone, so it is done once per sync. */
const groupsOf = (runs: Activity[]) => { let g = kept.get(runs); if (!g) kept.set(runs, (g = routes(runs))); return g }
let wanted: number | null = null // the route a run asked to open

const nameOf = (g: RouteGroup) => `${g.place ?? 'Route'}, ${km(g.km)} km`
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
const verdict = (pct: number) => (Math.abs(pct) < 1.5 ? 'About the same' : `${Math.abs(pct).toFixed(0)}% ${pct < 0 ? 'fewer' : 'more'} heartbeats`)
const tone = (pct: number) => (pct <= -1.5 ? 'good' : pct >= 1.5 ? 'over' : '')

function Outline({ sig }: { sig: string }) {
  return <svg className="rt-o" viewBox="-1 -1 22 22" aria-hidden="true">{cells(sig).map(([x, y]) => <rect key={`${x}-${y}`} x={x + 0.08} y={y + 0.08} width=".84" height=".84" rx=".3" />)}</svg>
}
/** Heartbeats per kilometre of every run on the route, with a line through groups of five. */
function BeatsChart({ g, run }: { g: RouteGroup; run?: Activity }) {
  const chart = useMemo(() => {
    const xs = g.runs.filter(r => beats(r) != null), from = xs.length ? dateOf(xs[0]) : '', dates = xs.length ? range(from, dateOf(xs.at(-1)!)) : [], at = new Map(dates.map((d, i) => [d, i])), i = (r: Activity) => at.get(dateOf(r))!
    const line: (number | null)[] = dates.map(() => null); xs.forEach((r, k) => { const near = xs.slice(Math.max(0, k - 4), k + 1).map(q => beats(q)!); if (near.length >= Math.min(3, xs.length)) line[i(r)] = near.reduce((a, b) => a + b, 0) / near.length })
    const panels: Panel[] = [{ h: 220, fmt: int, invert: true, series: [{ name: 'One run', hue: 'blue', pts: xs.map(r => ({ i: i(r), v: beats(r)! })) }, { name: 'Last five runs', hue: 'blue', v: line, gap: 150 }, ...(run && beats(run) ? [{ name: 'This run', hue: 'coral', pts: [{ i: i(run), v: beats(run)! }] }] : [])] }]
    return { dates, panels }
  }, [g, run])
  if (chart.dates.length < 2) return null
  return <><div className="rt-c"><p>Heartbeats per km</p><span className="muted">higher in the chart is better</span></div><TimeChart dates={chart.dates} panels={chart.panels} label="Heartbeats per kilometre on this route over time" /><ul className="legend inline"><li><u className="k soft blue" />One run</li><li><u className="k blue" />Average of the last five</li>{run && <li><u className="k coral" />This run</li>}</ul></>
}
const span = (s: Side) => (s.from === s.to ? dateLong(s.from) : s.from.slice(0, 4) === s.to.slice(0, 4) ? `${short(s.from)} – ${dateLong(s.to)}` : `${dateLong(s.from)} – ${dateLong(s.to)}`)
function ThenNow({ g }: { g: RouteGroup }) {
  const c = changeOn(g.runs); if (!c) return <p className="muted">These runs have no heart rate to compare.</p>
  const one = c.then.n === 1, row = (name: string, a: string, b: string, unit: string) => <tr><th>{name}</th><td>{a}{unit && <small>{unit}</small>}</td><td>{b}{unit && <small>{unit}</small>}</td></tr>
  return <table className="rt-t"><thead><tr><th><span className={cx('tag', tone(c.pct))}>{verdict(c.pct)}</span></th><td>{one ? 'First run' : `First ${c.then.n} runs`}<small>{span(c.then)}</small></td><td>{one ? 'Latest run' : `Latest ${c.now.n} runs`}<small>{span(c.now)}</small></td></tr></thead>
    <tbody>{row('Heartbeats per km', int(c.then.beats), int(c.now.beats), '')}{row('Pace', pace(c.then.pace), pace(c.now.pace), '/km')}{row('Heart rate', int(c.then.hr), int(c.now.hr), 'bpm')}</tbody></table>
}

/** This run among all others on the same route. */
export function RouteCard({ run }: { run: Activity }) {
  const { runs } = useApp(), g = useMemo(() => (run.sig ? groupsOf(runs).find(x => x.runs.some(r => r.id === run.id)) : undefined), [runs, run])
  if (!g) return null
  const mine = beats(run), all = g.runs.map(beats).filter(v => v != null), rank = mine == null ? null : all.filter(v => v < mine).length + 1, quick = g.runs.filter(r => r.sec / r.km < run.sec / run.km).length + 1
  return <Card title="Same route" side={<Btn onClick={() => { wanted = g.id; go('stats', 'routes') }}>All routes<ArrowRight weight="bold" size={15} /></Btn>} className="rt">
    <div className="rt-h"><Outline sig={run.sig!} /><div><p className="metric">{g.runs.length}<small>runs on this route</small></p><p className="muted">{rank != null && <>{rank === 1 ? 'Your fewest heartbeats here' : `${nth(rank)} fewest heartbeats of ${all.length}`}. </>}{quick === 1 ? 'Your fastest here.' : `${nth(quick)} fastest of ${g.runs.length}.`}</p></div></div>
    <ThenNow g={g} />{g.runs.length > 2 && <BeatsChart g={g} run={run} />}
  </Card>
}

function Detail({ g }: { g: RouteGroup }) {
  const last = g.runs.at(-1)!, shown = useMemo(() => [last], [last]), shape = useTracks(shown).get(last.id)?.shape, best = [...g.runs].filter(r => beats(r) != null).sort((a, b) => beats(a)! - beats(b)!).slice(0, 3)
  const xs = shape?.filter((_, i) => i % 2 === 0) ?? [], ys = shape?.filter((_, i) => i % 2 === 1) ?? [], link = (r: Activity, what: string) => <li key={r.id + what}><button type="button" onClick={() => go('runs', String(r.id))}><span><b>{what}</b><small>{dateLong(dateOf(r))}</small></span><span className="right"><b>{pace(r.sec / r.km)}<small> /km</small></b><small>{beats(r) != null ? `${int(beats(r)!)} beats per km` : 'no heart rate'}</small></span></button></li>
  return <Card title={nameOf(g)} className="rt rt-d" side={<span className="muted">{g.runs.length} runs</span>}>
    <div className="rt-two"><div>{shape ? <svg className="rt-map" viewBox={`-30 -30 ${Math.max(...xs) + 60} ${Math.max(...ys) + 60}`} role="img" aria-label="Outline of the route"><polyline points={xs.map((x, i) => `${x},${ys[i]}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg> : <Outline sig={last.sig!} />}<ThenNow g={g} /></div>
      <div>{g.runs.length > 2 && <BeatsChart g={g} />}</div></div>
    <ul className="rows rt-l">{best.map((r, i) => link(r, i ? `${nth(i + 1)} fewest heartbeats` : 'Fewest heartbeats'))}{link(last, 'Latest run')}{link(g.runs[0], 'First run')}</ul>
  </Card>
}
/** Every route you ran three times or more. */
export function RoutesTab() {
  const { runs, today } = useApp(), all = useMemo(() => groupsOf(runs), [runs]), often = all.filter(g => g.runs.length >= 3), [id, setId] = useState(() => { const w = wanted; wanted = null; return w }), [more, setMore] = useState(12)
  // open with the route run most often in the last half year
  const since = addDays(today, -182), recent = often.map(x => ({ x, n: x.runs.filter(r => dateOf(r) >= since).length })).sort((a, b) => b.n - a.n)[0]
  const g = all.find(x => x.id === id) ?? (recent?.n ? recent.x : often[0]), changes = useMemo(() => new Map(often.map(x => [x.id, changeOn(x.runs)])), [all]) // eslint-disable-line
  if (!g) return <Card title="Your routes"><div className="empty small"><p>Run the same route a few times. Then you can compare then and now here.</p></div></Card>
  return <div className="rt-tab">
    <Detail g={g} key={g.id} />
    <p className="stnote rt-n">Heartbeats per km: how often your heart beats for one kilometre. Fewer is usually a sign of better fitness. Heat, hills and a hard effort change the number too, so look at the long line and not at one run.</p>
    <ul className="rt-g" aria-label="Your routes">{often.slice(0, more).map(x => { const c = changes.get(x.id); return <li key={x.id}><button type="button" className="card" aria-pressed={x.id === g.id} onClick={() => { setId(x.id); document.querySelector('.rt-d')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}><Outline sig={x.runs.at(-1)!.sig!} /><span><b>{km(x.km)} km</b><small>{x.place ?? 'Route'}</small></span><span className="rt-s"><b>{x.runs.length}×</b><small>last {dateLong(dateOf(x.runs.at(-1)!))}</small></span>{c && <em className={cx('tag', tone(c.pct))}>{verdict(c.pct)}</em>}</button></li> })}</ul>
    {often.length > more && <Btn className="rt-more" onClick={() => setMore(more + 12)}>Show more routes</Btn>}
  </div>
}
