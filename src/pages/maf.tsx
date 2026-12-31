import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, CheckCircle, Minus, Target, TrendDown, TrendUp, Warning, WarningCircle, XCircle } from '@phosphor-icons/react'
import type { Activity } from '../../shared/types.ts'
import { addDays, MONTHS, short } from '../../shared/dates.ts'
import { BAND, dateOf, OVER_LIMIT, split } from '../../shared/maf.ts'
import * as V from '../../shared/mafview.ts'
import { limits } from '../../shared/stats.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, Tabs, useKeepInView } from '../ui.tsx'
import { clock, int, km, pace } from '../format.ts'
import { PageHead } from '../head.tsx'
import { go } from '../shell.tsx'
import { BarRows, dateLong, Stack, TimeChart, type Panel } from '../statcharts.tsx'
import { Fitness, Next } from './maffit.tsx'
import '../stats.css'
import '../maf.css'

const TABS = [['now', 'Overview'], ['fit', 'Fitness'], ['next', 'Next 4 weeks'], ['pace', 'Pace'], ['heart', 'Heart rate'], ['runs', 'Every run']] as const
type Tab = (typeof TABS)[number][0]
const pct = (v: number) => `${Math.round(v * 100)}%`, one = (v: number) => (Math.round(v * 10) / 10).toFixed(1), mins = (v: number) => `${int(v)} min`
const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`
const Key = ({ items }: { items: [string, string][] }) => <ul className="legend inline">{items.map(([hue, name]) => <li key={name}><u className={cx('k', hue)} />{name}</li>)}</ul>
const None = ({ children }: { children: ReactNode }) => <div className="empty small"><p>{children}</p></div>

type P = { v: V.View }
/** Is the pace at your MAF heart rate getting faster, and what is missing? Worked out in shared/mafview.ts. */
export function MafPage({ arg }: { arg: string }) {
  const { data, runs, state, plan, today, ceil } = useApp(), tab = (TABS.some(t => t[0] === arg) ? arg : 'now') as Tab, row = useKeepInView(tab)
  const rest = useMemo(() => limits(data.activities, data.days, state.settings.age, today).rest, [data, state.settings.age, today])
  const v = useMemo<V.View>(() => ({ runs, ceil, rest, s: state.settings, plan, today }), [runs, ceil, rest, state.settings, plan, today])
  return <><PageHead title={<>MAF progress<small>{ceil - BAND}–{ceil} bpm, ceiling {ceil}</small></>} />
    {!runs.some(r => r.hist) ? <Card><div className="empty"><p>This page fills in after your first run with a heart rate is synced.</p></div></Card> : <>
      <div className="stbar"><nav ref={row} className="sttabs" aria-label="MAF progress">{TABS.map(([id, name]) => <button type="button" key={id} aria-current={id === tab ? 'page' : undefined} onClick={() => go('maf', id === 'now' ? '' : id)}>{name}</button>)}</nav></div>
      <div className="stg maf">{tab === 'now' ? <Now v={v} /> : tab === 'fit' ? <Fitness /> : tab === 'next' ? <Next /> : tab === 'pace' ? <Pace v={v} /> : tab === 'heart' ? <Heart v={v} /> : <Every v={v} />}</div></>}</>
}

/* ---- overview ---- */
const HUE = { good: 'green', info: 'blue', watch: 'yellow', none: 'aqua' }
const MARK = { good: CheckCircle, close: WarningCircle, missing: XCircle }, STATE = { good: 'In place', close: 'Almost', missing: 'Missing' }
function Now({ v }: P) {
  const { ceil, today, runs } = v, cs = useMemo(() => V.checks(v), [v]), w = useMemo(() => V.verdictOf(v, cs), [v, cs]), t = w.trend
  const last4 = useMemo(() => V.between(runs, addDays(today, -28), today), [runs, today]), yearAgo = useMemo(() => V.estPace(V.between(runs, addDays(today, -393), addDays(today, -365)), ceil, v.rest), [v]) // eslint-disable-line
  const est = useMemo(() => V.estPace(last4, ceil, v.rest), [last4, ceil, v.rest]), grades = useMemo(() => V.GRADES.map(([g, name, tip]) => ({ g, name, tip, n: last4.filter(a => V.gradeOf(a, ceil) === g).length })), [last4, ceil]), good = grades[0].n, tests = useMemo(() => V.testsOf(runs, v.plan, ceil), [v]) // eslint-disable-line
  const Icon = t.state === 'faster' ? TrendUp : t.state === 'slower' ? TrendDown : w.tone === 'watch' ? Warning : Minus, away = t.pct == null ? null : t.state === 'same' ? 'About the same' : `${Math.abs(t.pct).toFixed(1)}% ${t.pct >= 0 ? 'faster' : 'slower'}`
  return <>
    <section className="card mafv"><div className="mafv-a"><span className={cx('blob lg', HUE[w.tone])}><Icon size={26} weight="bold" /></span><div><h2>{w.title}</h2><p>{w.text}</p></div></div>
      <dl className="facts"><div><dt>{t.by === 'estimate' ? 'MAF pace, estimate' : 'MAF pace'}</dt><dd>{pace(t.now)}<small>/km</small></dd></div>{away && <div><dt>Against 8 weeks before</dt><dd>{away}</dd></div>}
        {yearAgo && est && <div><dt>A year ago, estimate</dt><dd>{pace(yearAgo)}<small>/km</small></dd></div>}<div><dt>MAF runs in 4 weeks</dt><dd>{good}<small>of {last4.length}</small></dd></div><div><dt>In place</dt><dd>{w.ok}<small>of {w.of}</small></dd></div></dl>
      {w.fix && <div className="maffix"><Target size={24} /><div><b>Fix this first: {w.fix.name[0].toLowerCase()}{w.fix.name.slice(1)}</b><p>{w.fix.fix}</p></div><Btn onClick={() => go('maf', 'next')}>See the plan<ArrowRight weight="bold" size={15} /></Btn></div>}</section>
    <Card title="In place and missing" side={<span className="muted small">past 4 weeks</span>}><ul className="mafc">{cs.map(c => { const I = MARK[c.state]; return <li key={c.id} className={c.state}>
      <I size={24} aria-label={STATE[c.state]} /><div><p><b>{c.name}</b><span><b>{c.now}</b>{c.was && c.was !== c.now && <small>was {c.was}</small>}</span></p><div className="bar"><i style={{ width: `${Math.max(2, c.part * 100)}%` }} /></div><small>Goal: {c.goal}. {c.why}</small>{c.state !== 'good' && <p className="mafdo">{c.fix}</p>}</div></li> })}</ul></Card>
    <Card title="What your runs were" className="s6 fill" side={<span className="muted small">past 4 weeks</span>}>{last4.length ? <BarRows rows={grades.filter(g => g.n || g.g !== 'none').map(g => ({ key: g.g, name: g.name, part: g.n, value: String(g.n), hue: g.g === 'maf' ? 'blue' : g.g === 'easy' ? 'green' : g.g === 'mixed' || g.g === 'hard' ? 'coral' : 'grey', tip: `${g.name}\n${g.tip}` }))} /> : <None>No runs in the past four weeks.</None>}</Card>
    <Card title="MAF test" className="s6 fill">{tests.length ? <ul className="maft">{tests.slice(0, 5).map((x, i) => { const old = tests[i + 1]?.pace, by = x.pace && old ? Math.round(old - x.pace) : null; return <li key={x.a.id}><button type="button" onClick={() => go('runs', String(x.a.id))}><span>{dateLong(dateOf(x.a))}</span><b>{pace(x.pace)} /km</b><small>{by == null ? '' : by === 0 ? 'same' : `${Math.abs(by)} s ${by > 0 ? 'faster' : 'slower'}`}</small></button></li> })}</ul> : <p className="mafp">No test yet. Run 5 km on the same flat route once a month and keep your heart rate at {ceil - BAND}–{ceil}. A faster time at the same heart rate is progress.</p>}
        {(() => { const n = V.nextTest(v.plan, today); return n && <p className="mafp muted">Next in your plan: {dateLong(n)}</p> })()}<div className="row"><Btn onClick={() => go('plan')}>Open plan<ArrowRight weight="bold" size={15} /></Btn></div></Card>
    <Weeks v={v} />
    <p className="stnote">A MAF run stays under {ceil} bpm for 90% of the time and inside {ceil - BAND}–{ceil} for 40% or more. Walks are left out of all numbers here. These are this app's own rules built on Maffetone's method, not medical advice.</p>
  </>
}
/** Twelve weeks and four goals: what was kept, what was missed. */
function Weeks({ v }: P) {
  const aim = V.bandAim(v.s), ws = useMemo(() => V.weekRows(v.runs, v.ceil, aim, v.today, 12), [v, aim]), box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (box.current) box.current.scrollLeft = box.current.scrollWidth }, []) // the newest week first on a phone
  const rows: [string, string, 'runs' | 'band' | 'under' | 'long', (w: V.WeekRow) => string][] = [['Runs', `${V.RUNS_WEEK} or more`, 'runs', w => (w.runs ? String(w.runs) : '')], ['Aerobic', `${v.ceil - V.AERO}–${v.ceil}, ${aim} min`, 'band', w => (w.aero >= 0.5 ? int(w.aero) : '')], ['Over', 'at most 10%', 'under', w => (w.share == null ? '' : pct(w.share))], ['Longest', `${V.LONG_MIN} min`, 'long', w => (w.long ? int(w.long) : '')]]
  return <Card title="Week by week" side={<Key items={[['green', 'Reached'], ['', 'Missed'], ['still', 'This week, still open']]} />}><div className="stscroll" ref={box} tabIndex={0} aria-label="Weeks, scrolls sideways"><table className="mafw"><thead><tr><th />{ws.map(w => <th key={w.start}>{short(w.start)}</th>)}<th>Kept</th></tr></thead>
    <tbody>{rows.map(([name, goal, k, f]) => <tr key={k}><th>{name}<small>{goal}</small></th>{ws.map(w => <td key={w.start}><span className={w.ok[k] && (k !== 'under' || !w.open) ? 'yes' : w.open ? 'open' : 'no'} data-tip={`Week of ${short(w.start)}\n${name}: ${f(w) || 'none'}${w.open ? ', still open' : w.ok[k] ? ', reached' : ', missed'}`}>{f(w) || '–'}</span></td>)}<td><b>{ws.filter(w => w.ok[k] && !w.open).length}</b> of {ws.filter(w => !w.open).length}</td></tr>)}</tbody></table></div></Card>
}

/* ---- pace ---- */
type Span = '1' | '3' | 'all'
type Other = 'before' | 'year' | 'best'
function Pace({ v }: P) {
  const { runs, ceil, rest, today } = v, [span, setSpan] = useState<Span>('1'), [other, setOther] = useState<Other>('year'), [more, setMore] = useState(12)
  const first = useMemo(() => dateOf(runs.filter(r => r.hist).reduce((a, b) => (a.start < b.start ? a : b))), [runs]), months = useMemo(() => V.monthRows(runs, ceil, rest, today), [runs, ceil, rest, today]), best = useMemo(() => V.bestBlock(v), [v]), now = useMemo(() => V.blockOf(v, today), [v, today]), after = useMemo(() => (best && addDays(best.to, 28) <= today ? V.blockOf(v, addDays(best.to, 28)).pace : null), [best, v, today])
  const trend = useMemo(() => {
    const weekly = span === '1', from = span === 'all' ? first : addDays(today, -365 * Number(span)), dates: string[] = []
    if (weekly) for (let i = 52; i >= 0; i--) { const d = addDays(today, -7 * i); if (d >= first) dates.push(d) }
    const ms = [...months].reverse().filter(m => `${m.m}-28` >= from); if (!weekly) dates.push(...ms.map(m => `${m.m}-01`))
    const at = (d: string) => V.between(runs, addDays(d, -28), d), est = weekly ? dates.map(d => V.estPace(at(d), ceil, rest)) : ms.map(m => m.est), maf = weekly ? dates.map(d => V.bandPace(at(d), ceil)) : ms.map(m => m.maf)
    return { dates, n: est.filter(x => x != null).length, panels: [{ h: 280, pace: true, invert: true, fmt: pace, series: [{ name: 'From all running', hue: 'blue', v: est, gap: weekly ? 5 : 3, fmt: (x: number) => `${pace(x)} /km` }, { name: 'Measured in the band', hue: 'coral', pts: maf.flatMap((x, i) => (x == null ? [] : [{ i, v: x }])), fmt: (x: number) => `${pace(x)} /km` }] }] as Panel[] }
  }, [runs, months, ceil, rest, today, span, first])
  const curve = useMemo(() => {
    const a = V.paceCurve(V.between(runs, addDays(today, -90), today), ceil), old = other === 'best' && best ? V.between(runs, addDays(best.from, -1), best.to) : other === 'year' ? V.between(runs, addDays(today, -455), addDays(today, -365)) : V.between(runs, addDays(today, -180), addDays(today, -90)), b = V.paceCurve(old, ceil), both = a.flatMap((p, i) => (p.pace && b[i].pace ? [b[i].pace! - p.pace] : []))
    const name = other === 'best' ? 'Top MAF weeks' : other === 'year' ? 'A year earlier' : '90 days before'
    return { dates: a.map(p => String(p.bpm)), name, gain: both.length >= 3 ? both.reduce((x, y) => x + y, 0) / both.length : null, n: a.filter(p => p.pace).length, m: b.filter(p => p.pace).length, panels: [{ h: 330, pace: true, invert: true, fmt: pace, series: [{ name, hue: 'grey', v: b.map(p => p.pace), dash: true, gap: 2, fmt: (x: number) => `${pace(x)} /km` }, { name: 'Past 90 days', hue: 'blue', v: a.map(p => p.pace), gap: 2, fmt: (x: number) => `${pace(x)} /km` }] }] as Panel[] }
  }, [runs, ceil, today, other, best])
  const rows: [string, (b: V.Block) => string, string][] = [['In the band a week', b => mins(b.band / 4), 'band'], ['Time over the ceiling', b => (b.share == null ? '—' : pct(b.share)), 'over'], ['MAF runs', b => `${b.good} of ${b.runs}`, 'good'], ['Runs a week', b => one(b.runs / 4), 'runs'], ['Distance a week', b => `${km(b.km / 4)} km`, 'km'], ['Longest run', b => mins(b.long), 'long'], ['Pace at MAF heart rate', b => `${pace(b.pace)} /km`, 'pace']]
  return <>
    <Card title="Pace at your MAF heart rate" side={<><Key items={[['blue', 'Estimate from all running'], ['coral', `Measured at ${ceil - BAND}–${ceil}`]]} /><Tabs label="Period" value={span} onChange={setSpan} options={[['1', '1 year'], ['3', '3 years'], ['all', 'All']]} /></>}>{trend.n > 1 ? <TimeChart dates={trend.dates} panels={trend.panels} when={span === '1' ? d => `4 weeks to ${dateLong(d)}` : monthName} label="Pace at the MAF heart rate over time" /> : <None>Not enough running with a heart rate in this period.</None>}
      <p className="stnote">Higher is faster. The estimate turns running at any heart rate into the pace you would hold at {ceil - BAND / 2} bpm. A single point can easily be off by 5%, so look at the direction over months.</p></Card>
    <Card title="Pace at each heart rate" className="s7 fill" side={<Tabs label="Compare with" value={other} onChange={setOther} options={[['before', '90 days before'], ['year', 'Year earlier'], ...(best ? [['best', 'Top MAF weeks'] as [Other, string]] : [])]} />}>
      {curve.n > 1 ? <><TimeChart dates={curve.dates} panels={curve.panels} when={d => `${Number(d) - 4}–${d} bpm`} ticksAt={curve.dates.map((d, i) => ({ i, text: d })).filter((_, i) => i % 2 === 0)} mark={{ i: curve.dates.indexOf(String(ceil)), text: 'ceiling' }} label="Pace at each heart rate" /><Key items={[['blue', 'Past 90 days'], ['grey', curve.name]]} />
        <p className="stnote">{curve.m < 2 ? `Too little running to compare: ${curve.name.toLowerCase()}.` : curve.gain == null ? 'The two lines share too few heart rates to compare.' : Math.abs(curve.gain) < 5 ? 'The two lines are about the same.' : `At the same heart rate you are ${Math.round(Math.abs(curve.gain))} seconds a km ${curve.gain > 0 ? 'faster' : 'slower'} on average.`} When the whole line moves up, your engine got stronger.</p></> : <None>Not enough running in the past 90 days.</None>}</Card>
    <Card title="Now against your top MAF weeks" className="s5 fill">{best ? <><table className="sttable mafb"><thead><tr><th /><th>Past 4 weeks</th><th>Top<small>{short(best.from)} to {dateLong(best.to)}</small></th></tr></thead><tbody>{rows.map(([name, f, k]) => <tr key={k}><th>{name}</th><td><b>{f(now)}</b></td><td>{f(best)}</td></tr>)}</tbody></table><p className="stnote">Top = the four weeks of the past three years with the most minutes in your band.{after != null && best.pace != null && ` In the four weeks after them your pace ${Math.abs(best.pace - after) < 5 ? 'stayed about the same' : `went from ${pace(best.pace)} to ${pace(after)} /km`}.`}</p></> : <None>Appears after four weeks with an hour or more in your band.</None>}</Card>
    <Card title="Every month"><div className="stscroll" tabIndex={0} aria-label="Months, scrolls sideways"><table className="sttable"><thead><tr><th>Month</th><th>Runs</th><th>MAF runs</th><th>Distance<small>km</small></th><th>In band<small>min</small></th><th>Over ceiling</th><th data-tip={`MAF pace\nMeasured between ${ceil - BAND} and ${ceil} bpm, 15 minutes or more`}>MAF pace<small>/km</small></th><th data-tip={'Estimate\nWorked out from running at every heart rate'}>Estimate<small>/km</small></th><th data-tip={'Drift\nMore heartbeats per metre in the second half'}>Drift</th></tr></thead>
      <tbody>{months.slice(0, more).map(m => <tr key={m.m} className={m.runs ? '' : 'zero'}><th>{monthName(m.m)}</th><td>{m.runs || '—'}</td><td>{m.runs ? m.good : '—'}</td><td>{m.km ? km(m.km) : '—'}</td><td>{m.known ? int(m.band) : '—'}</td><td>{m.share == null ? '—' : pct(m.share)}</td><td><b>{pace(m.maf)}</b></td><td>{pace(m.est)}</td><td>{m.drift == null ? '—' : `${one(m.drift)}%`}</td></tr>)}</tbody></table></div>{months.length > more && <div className="row"><Btn onClick={() => setMore(more + 24)}>Show more months</Btn></div>}</Card>
  </>
}

/* ---- heart rate ---- */
const DAYS: [string, string][] = [['28', '4 weeks'], ['90', '3 months'], ['365', '1 year']]
function Heart({ v }: P) {
  const { runs, ceil, today } = v, aim = V.bandAim(v.s), [span, setSpan] = useState('90')
  const ws = useMemo(() => V.weekRows(runs, ceil, aim, today, 26), [runs, ceil, aim, today]), mine = useMemo(() => V.between(runs, addDays(today, -Number(span)), today).filter(a => V.gradeOf(a, ceil) !== 'walk'), [runs, today, span, ceil])
  const deep = useMemo(() => V.depths(mine, ceil), [mine, ceil]), all = deep.reduce((n, p) => n + p.min, 0), over = deep.filter(p => p.over).reduce((n, p) => n + p.min, 0)
  const start = useMemo(() => { const now = V.startCurve(mine, ceil); return { n: now.filter(x => x != null).length, dates: now.map((_, i) => String(i + 1)), panels: [{ h: 230, fmt: int, refs: [{ v: ceil, text: `ceiling ${ceil}`, left: true }], hi: Math.max(ceil + 8, ...now.map(x => (x ?? 0) + 4)), series: [{ name: 'Usual heart rate', hue: 'coral', v: now, gap: 2, fmt: (x: number) => `${int(x)} bpm` }] }] as Panel[] } }, [mine, ceil])
  const passed = mine.map(a => V.passedAt(a, ceil)).filter(x => x != null), early = passed.filter(x => x > 0 && x <= V.EASY_START).length
  const drift = useMemo(() => {
    const xs = runs.filter(a => a.flow?.drift != null && dateOf(a) > addDays(today, -365) && Math.abs(a.flow.drift) < 25 && V.isRun(a, ceil)).sort((a, b) => a.start.localeCompare(b.start)); if (xs.length < 2) return null
    const dates: string[] = []; for (let d = dateOf(xs[0]); d <= today; d = addDays(d, 1)) dates.push(d)
    const at = new Map(dates.map((d, i) => [d, i])), line = dates.map((d, i) => { if (i % 7 && d !== today) return null; const m = xs.filter(a => dateOf(a) <= d && dateOf(a) > addDays(d, -42)); return m.length >= 3 ? V.driftOf(m, ceil) : null })
    return { dates, panels: [{ h: 230, fmt: (x: number) => `${Math.round(x)}%`, refs: [{ v: V.DRIFT_OK, text: '' }], series: [{ name: 'One run', hue: 'blue', pts: xs.map(a => ({ i: at.get(dateOf(a))!, v: a.flow!.drift! })), fmt: (x: number) => `${one(x)}%` }, { name: 'Usual, 6 weeks', hue: 'blue', v: line, gap: 15, fmt: (x: number) => `${one(x)}%` }] }] as Panel[] }
  }, [runs, today, ceil])
  const names = [`Under ${ceil - BAND}`, `In the band`, `1 to 5 over`, `6 to 15 over`, `More than 15 over`]
  return <>
    <Card title="Minutes per week" side={<Key items={[['blue', `${ceil - BAND}–${ceil}`], ['aqua', `${ceil - V.AERO}–${ceil - BAND - 1}`], ['green', `Under ${ceil - V.AERO}`], ['coral', `Over ${ceil}`]]} />}><Stack label="Minutes in, below and over the band per week" fmt={int} hues={['blue', 'aqua', 'green', 'coral']} names={['In the band', 'Easy aerobic', 'Lower', 'Over']} aim={aim} aimName={`aerobic goal: ${aim} min`} items={ws.map((w, i) => ({ key: w.start, title: `${short(w.start)} to ${short(addDays(w.start, 6))}`, tick: i === 0 || ws[i - 1].start.slice(5, 7) !== w.start.slice(5, 7) ? MONTHS[Number(w.start.slice(5, 7)) - 1] : undefined, parts: [w.band, w.aero - w.band, w.below - (w.aero - w.band), w.over], rows: [['Runs', String(w.runs)]] }))} />
      <p className="stnote">The two blue parts together should reach the dashed line. The coral part should stay under a tenth of the bar.</p></Card>
    <Card title="How far over" className="s6 fill" side={<Tabs label="Period" value={span} onChange={setSpan} options={DAYS} />}>{all ? <><p className="metric">{pct(over / all)}<small>of {int(all / 60)} hours over {ceil}, goal at most {pct(OVER_LIMIT)}</small></p><BarRows rows={deep.map((p, i) => ({ key: p.key, name: <>{names[i]}<small>{i === 0 ? '' : i === 4 ? `${p.from} and over` : `${p.from}–${p.to} bpm`}</small></>, part: p.min, value: pct(p.min / all), sub: mins(p.min), hue: p.over ? 'coral' : i === 1 ? 'blue' : 'green' }))} /></> : <None>No runs with a heart rate in this period.</None>}</Card>
    <Card title="How your runs start" className="s6 fill" side={<span className="muted small">{DAYS.find(d => d[0] === span)![1]}</span>}>{start.n > 1 ? <><p className="metric">{early} of {passed.length}<small>runs went over {ceil} in the first {V.EASY_START} minutes</small></p><TimeChart dates={start.dates} panels={start.panels} when={d => `Minute ${d}`} ticksAt={[0, 4, 9, 14].map(i => ({ i, text: `${i + 1} min` }))} label="Usual heart rate in the first 15 minutes" /></> : <None>Needs three runs with a recording in this period.</None>}</Card>
    <Card title="Heart-rate drift" side={<Key items={[['blue', 'Usual, 6 weeks'], ['low', 'One run']]} />}>{drift ? <TimeChart dates={drift.dates} panels={drift.panels} label="Heart-rate drift per run over the past year" /> : <None>Needs two runs with 20 minutes of running after the warm-up.</None>}<p className="stnote">How many more heartbeats each metre costs in the second half of a run. The dashed line is the goal, {V.DRIFT_OK}% or less. It falls as your base grows. Heat and thirst push it up.</p></Card>
  </>
}

/* ---- every run ---- */
const TAG: Record<V.Grade, string> = { maf: 'good', easy: 'good', walk: '', mixed: 'over', hard: 'over', none: '' }
function Every({ v }: P) {
  const { runs, ceil } = v, [show, setShow] = useState<'all' | V.Grade>('all'), [more, setMore] = useState(25)
  const graded = useMemo(() => runs.map(a => ({ a, g: V.gradeOf(a, ceil) })), [runs, ceil]), shown = graded.filter(x => show === 'all' || x.g === show), n = (g: V.Grade) => graded.filter(x => x.g === g).length
  const line = ({ a, g }: { a: Activity; g: V.Grade }) => { const s = split(a, ceil), at = V.passedAt(a, ceil)
    return <tr key={a.id}><th><button type="button" className="link" onClick={() => go('runs', String(a.id))}>{dateLong(dateOf(a))}</button></th><td><span className={cx('tag', TAG[g])}>{V.GRADES.find(x => x[0] === g)![1]}</span></td><td>{km(a.km)}</td><td>{clock(a.sec)}</td><td>{a.hr ?? '—'}</td>
      <td>{s ? <span className="mafbar" role="img" aria-label={`${mins(s.below / 60)} below, ${mins(s.band / 60)} in the band, ${mins(s.above / 60)} over`} data-tip={`${mins(s.band / 60)} in the band\n${mins(s.below / 60)} below, ${mins(s.above / 60)} over`}>{([['in', s.band], ['low', s.below], ['over', s.above]] as const).map(([c, x]) => x > 0 && <i key={c} className={c} style={{ flexGrow: x }} />)}</span> : '—'}</td>
      <td>{s ? pct(s.above / s.total) : '—'}</td><td><b>{pace(V.bandPace([a], ceil, 300))}</b></td><td>{pace(V.estPace([a], ceil, v.rest, 600))}</td><td>{at == null ? '—' : at === 0 ? 'no' : `min ${at}`}</td><td>{a.flow?.drift == null ? '—' : `${one(a.flow.drift)}%`}</td></tr> }
  return <Card title="Every run" count={shown.length} side={<select className="stsel" aria-label="Kind of run" value={show} onChange={e => { setShow(e.target.value as typeof show); setMore(25) }}><option value="all">All runs</option>{V.GRADES.filter(([g]) => n(g)).map(([g, name]) => <option key={g} value={g}>{name} ({n(g)})</option>)}</select>}>
    <div className="stscroll" tabIndex={0} aria-label="Runs, scrolls sideways"><table className="sttable mafr"><thead><tr><th>Date</th><th>Kind</th><th>Distance<small>km</small></th><th>Time</th><th>Heart rate<small>bpm</small></th><th>Band, below, over</th><th>Over</th><th data-tip={'MAF pace\nMeasured inside the band, five minutes or more'}>MAF pace<small>/km</small></th><th data-tip={'Estimate\nThe same from all heart rates. One run can be off by 5% or more'}>Estimate<small>/km</small></th><th data-tip={`Went over early\nThe minute your heart rate passed ${ceil} and stayed there, in the first 15`}>Over early</th><th data-tip={'Drift\nMore heartbeats per metre in the second half'}>Drift</th></tr></thead><tbody>{shown.slice(0, more).map(line)}</tbody></table></div>
    {shown.length > more && <div className="row"><Btn onClick={() => setMore(more + 50)}>Show more runs</Btn></div>}</Card>
}
