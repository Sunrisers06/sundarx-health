import { useMemo, useState, type ReactNode } from 'react'
import type { Activity, Form } from '../../shared/types.ts'
import { addDays, DAYS, DAYS_LONG, diffDays, iso, MONTHS, MONTHS_LONG, range, short, weekStart } from '../../shared/dates.ts'
import { dateOf, mafPace } from '../../shared/maf.ts'
import * as S from '../../shared/stats.ts'
import { useApp } from '../store.tsx'
import { Card, cx, Tabs, useKeepInView } from '../ui.tsx'
import { clock, int, km, pace } from '../format.ts'
import { PageHead } from '../head.tsx'
import { go } from '../shell.tsx'
import { BarRows, Columns, dateLong, heat, Scatter, TimeChart, YearCurves, type Panel } from '../statcharts.tsx'
import { RoutesTab } from '../routes.tsx'
import { Key, monthName, None, Tile } from '../statparts.tsx'
import { BodyTab, BodyTable, MoveTab, TrainTab, SleepTab } from './statsbody.tsx'
import '../stats.css'

const TABS = [['fitness', 'Fitness'], ['volume', 'Volume'], ['intensity', 'Intensity'], ['technique', 'Technique'], ['habits', 'Habits'], ['records', 'Records'], ['routes', 'Routes'], ['body', 'Body'], ['sleep', 'Sleep'], ['move', 'Movement'], ['train', 'Training'], ['table', 'Table']] as const
type Tab = (typeof TABS)[number][0]
const one = (v: number) => v.toFixed(1), pct = (v: number) => `${Math.round(v * 100)}%`
const hours = (sec: number) => (sec >= 3600 ? `${Math.floor(sec / 3600)} h ${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}` : `${Math.round(sec / 60)} min`)
const zoneTime = (sec: number) => (sec >= 36000 ? `${int(sec / 3600)} h` : hours(sec))
const openRun = (id: number) => go('runs', String(id))
const monthsBack = (today: string, n: number) => iso(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - n, 1)
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** Everything here is worked out from your Garmin history: runs in shared/stats.ts, health in shared/body.ts. */
export function Stats({ arg }: { arg: string }) {
  const { data, runs, state, today } = useApp(), tab = (TABS.some(t => t[0] === arg) ? arg : 'fitness') as Tab
  const l = useMemo(() => S.limits(data.activities, data.days, state.settings.age, today), [data, state.settings.age, today])
  const Health = tab === 'body' ? BodyTab : tab === 'sleep' ? SleepTab : tab === 'move' ? MoveTab : tab === 'train' ? TrainTab : null
  return <><PageHead title="Statistics" />
    {Health ? <Health bar={side => <Bar tab={tab}>{side}</Bar>} /> : tab === 'table' && !runs.length ? <><Bar tab="table" /><div className="stg"><BodyTable /></div></> : !runs.length ? <><Bar tab={tab} /><Card><div className="empty"><p>Your running statistics appear after your first run is synced.</p></div></Card></>
    : tab === 'fitness' ? <Fitness l={l} /> : tab === 'volume' ? <Volume l={l} /> : tab === 'intensity' ? <Intensity l={l} /> : tab === 'technique' ? <Technique l={l} /> : tab === 'habits' ? <Habits /> : tab === 'records' ? <RecordsTab /> : tab === 'routes' ? <><Bar tab="routes" /><RoutesTab /></> : <TableTab l={l} />}</>
}

const Bar = ({ tab, children }: { tab: Tab; children?: ReactNode }) => { const row = useKeepInView(tab); return <div className="stbar"><nav ref={row} className="sttabs" aria-label="Statistics">{TABS.map(([id, name]) => <button type="button" key={id} aria-current={id === tab ? 'page' : undefined} onClick={() => go('stats', id)}>{name}</button>)}</nav>{children}</div> }

/* ---- fitness ---- */
type Span = '90' | '365' | 'all'
const SPANS: [Span, string][] = [['90', '3 months'], ['365', '1 year'], ['all', 'All']]
const formWord = (v: number) => (v > 10 ? 'very fresh' : v > 3 ? 'fresh' : v >= -10 ? 'balanced' : v >= -25 ? 'training hard' : 'very tired')
const ratioWord = (v: number) => (v < 0.8 ? 'less than usual' : v <= 1.3 ? 'steady' : v <= 1.5 ? 'rising fast' : 'big jump')

/** Share of a zone's time above the ceiling, for the zone the ceiling cuts through. */
const overIn = (runs: Activity[], z: { from: number; to: number }, ceil: number) => {
  let all = 0, over = 0
  for (const a of runs) a.hist?.s.forEach((sec, i) => { const b = a.hist!.f + i; if (b >= z.from && b <= z.to) { all += sec; if (b > ceil) over += sec } })
  return all ? over / all : 0
}
function Fitness({ l }: { l: S.Limits }) {
  const { data, runs, today } = useApp(), [span, setSpan] = useState<Span>('365')
  const days = useMemo(() => S.loadDays(data.activities, l, today), [data, l, today]), now = useMemo(() => S.loadNow(days), [days])
  const vo = useMemo(() => S.voRuns(runs, l), [runs, l]), first = days[0]?.d ?? today, from = span === 'all' ? first : addDays(today, -Number(span)) < first ? first : addDays(today, -Number(span))
  const voNow = useMemo(() => S.voTrend(vo, addDays(today, -365), today).map(x => x.v), [vo, today]), v = voNow.at(-1) ?? null, best = Math.max(0, ...voNow.filter((x): x is number => x != null))
  const shape = useMemo(() => S.marathonShape(runs, v, today), [runs, v, today]), races = useMemo(() => S.races(v, shape), [v, shape])
  const load = useMemo(() => {
    const cut = days.filter(x => x.d >= from), weekly = cut.length > 500
    // Over many years one point a week is enough to see; load is then the week's total.
    const xs = !weekly ? cut : cut.filter((_, i) => (cut.length - 1 - i) % 7 === 0).map(x => ({ ...x, load: cut.filter(q => q.d <= x.d && q.d > addDays(x.d, -7)).reduce((n, q) => n + q.load, 0) }))
    const panels: Panel[] = [
      { h: 210, title: 'Fitness and fatigue', zero: true, fmt: int, series: [{ name: 'Fatigue', hue: 'coral', v: xs.map(x => x.fatigue), fmt: one }, { name: 'Fitness', hue: 'blue', v: xs.map(x => x.fitness), fmt: one }] },
      { h: 100, title: weekly ? 'Training load per week' : 'Training load per day', zero: true, fmt: int, series: [{ name: 'Load', hue: 'grey', as: 'bars', v: xs.map(x => x.load || null) }] },
      { h: 120, title: 'Form', zero: true, fmt: int, series: [{ name: 'Form', hue: 'green', as: 'area', v: xs.map(x => x.form), fmt: one }] }]
    return { dates: xs.map(x => x.d), panels }
  }, [days, from])
  const trend = useMemo(() => {
    const dates = range(from, today), at = new Map(dates.map((d, i) => [d, i])), mine = vo.filter(x => at.has(x.d)), t = S.voTrend(vo, from, today), watch = dates.map((): number | null => null); mine.forEach(x => { if (x.garmin != null) watch[at.get(x.d)!] = x.garmin })
    const all = [...mine.map(x => x.est), ...watch.filter((x): x is number => x != null)].sort((a, b) => a - b), lo = all[Math.floor(all.length * 0.02)] ?? 20, hi = all[Math.ceil(all.length * 0.99) - 1] ?? 50
    const panels: Panel[] = [{ h: 260, fmt: v => String(Math.round(v * 10) / 10), lo: Math.floor(lo - 2), hi: Math.ceil(hi + 2), series: [{ name: 'One run', hue: 'blue', pts: mine.map(x => ({ i: at.get(x.d)!, v: x.est })), fmt: one }, { name: 'Your watch', hue: 'yellow', v: watch, gap: 45, dash: true, fmt: v => String(v) }, { name: '30-day average', hue: 'blue', v: t.map(x => x.v), fmt: one }] }]
    return { dates, panels, any: mine.length > 1 }
  }, [vo, from, today])
  if (!now) return <><Bar tab="fitness" /><Card><None>Fitness needs runs with a heart rate. Wear your watch or a chest strap and sync.</None></Card></>
  return <><Bar tab="fitness" /><div className="stg">
    <div className="sttiles">
      <Tile name="Effective VO2max" value={v ? one(v) : '—'} word={v ? (best - v < 0.3 ? 'your best in a year' : `best in a year ${one(best)}`) : 'no recent runs'} tip={'Effective VO2max\nWhat your pace at your heart rate says about fitness, averaged over 30 days. Easy runs in heat or with walking breaks pull it down.'} />
      <Tile name="Marathon shape" value={shape ? `${Math.round(shape.pct)}%` : '—'} word={shape ? `${one(shape.weekKm)} of ${Math.round(shape.weekGoal)} km a week` : ''} tip={'Marathon shape\nHow much of the weekly distance and long running a marathon at your fitness needs. 100% is fully trained for it.'} />
      <Tile name="Fitness" hue="blue" value={one(now.fitness)} word={`${pct(now.fitness / (now.fitnessPeak || 1))} of your peak`} tip={'Fitness\nAverage training load of the past 42 days. Also called CTL.'} />
      <Tile name="Fatigue" hue="coral" value={one(now.fatigue)} word={`${pct(now.fatigue / (now.fatiguePeak || 1))} of your peak`} tip={'Fatigue\nAverage training load of the past 7 days. Also called ATL.'} />
      <Tile name="Form" hue="green" value={`${now.form > 0 ? '+' : ''}${one(now.form)}`} word={formWord(now.form)} tip={'Form\nFitness minus fatigue as they stood the day before. Above zero you are rested, far below zero you are tired. Also called TSB.'} />
      <Tile name="Workload ratio" value={now.ratio == null ? '—' : now.ratio.toFixed(2)} word={now.ratio == null ? '' : ratioWord(now.ratio)} tip={'Workload ratio\nLoad of the past 7 days against the past 28. Between 0.8 and 1.3 is a steady build.'} />
      <Tile name="Monotony" value={now.monotony == null ? '—' : now.monotony.toFixed(2)} word={now.monotony == null ? 'no training this week' : now.monotony < 1.5 ? 'well varied' : now.monotony < 2 ? 'little variation' : 'too even'} tip={'Monotony\nHow alike the past 7 days were. Mixing hard, easy and free days keeps it under 1.5.'} />
      <Tile name="Training strain" value={now.strain == null ? '—' : int(now.strain)} word={`load ${int(now.week)} this week`} tip={'Training strain\nThe load of the past 7 days multiplied by monotony. High values need more rest.'} />
    </div>
    <Card title="Training load" side={<><Key items={[['blue', 'Fitness'], ['coral', 'Fatigue'], ['green', 'Form']]} /><Tabs label="Period" value={span} onChange={setSpan} options={SPANS} /></>}><TimeChart dates={load.dates} panels={load.panels} label="Fitness, fatigue, load and form" /></Card>
    <Card title="Effective VO2max" side={<><Key items={[['blue', '30-day average'], ['low', 'One run'], ['yellow', 'Your watch']]} /><Tabs label="Period" value={span} onChange={setSpan} options={SPANS} /></>}>{trend.any ? <TimeChart dates={trend.dates} panels={trend.panels} label="Effective VO2max per run, its 30-day average and the watch's value" /> : <None>No runs with a heart rate in this period.</None>}</Card>
    <Card title="Marathon shape" className="s4 fill">{shape ? <><p className="metric">{Math.round(shape.pct)}%<small>of a marathon build</small></p>
      <Goal name="Distance a week" value={`${one(shape.weekKm)} of ${Math.round(shape.weekGoal)} km`} part={shape.week} tip={'Distance a week\nYour average over the past 26 weeks'} />
      <Goal name={`Long runs towards ${Math.round(shape.longGoal)} km`} value={pct(shape.long)} part={shape.long} tip={'Long runs\nLong runs of the past 10 weeks. Recent and longer ones count more.'} /></> : <None>Needs a recent VO2max.</None>}</Card>
    <Card title="Race times" className="s8 fill">{races.length ? <div className="stscroll"><table className="sttable"><thead><tr><th>Distance</th><th data-tip={'Fully trained\nWhat your VO2max allows with enough distance in your legs'}>Fully trained</th><th data-tip={'Today\nSlower where your marathon shape is under what the distance needs'}>Today</th><th>Pace today</th><th data-tip={'Shape needed\nMarathon shape this distance asks for'}>Shape needed</th><th>You have</th></tr></thead>
      <tbody>{races.map(r => { const need = shape?.needs.find(x => Math.abs(x.km - r.km) < 0.2)?.pct; return <tr key={r.km}><th>{r.name}</th><td>{clock(r.sec)}</td><td><b>{clock(r.real)}</b></td><td>{pace(r.real / r.km)} /km</td><td>{need ? `${Math.round(need)}%` : '—'}</td><td>{shape && need ? <span className={cx('tag', shape.pct >= need && 'good')}>{shape.pct >= need ? 'Ready' : pct(shape.pct / need)}</span> : '—'}</td></tr> })}</tbody></table></div> : <None>Needs a recent VO2max.</None>}</Card>
    <p className="stnote">Estimates from pace and heart rate, not Garmin scores or medical advice. Highest heart rate {l.max} {l.maxFrom === 'runs' ? 'from your runs' : 'from your age'}, resting {l.rest} {l.restFrom === 'watch' ? 'from your watch' : 'assumed'}.</p>
  </div></>
}
const Goal = ({ name, value, part, tip }: { name: string; value: string; part: number; tip: string }) => <div className="goalbar" data-tip={tip} tabIndex={0}><div><span>{name}</span><b>{value}</b></div><i><em style={{ width: `${Math.min(100, part * 100)}%` }} /></i></div>

/* ---- volume ---- */
function Volume({ l }: { l: S.Limits }) {
  const { runs, today } = useApp(), rows = useMemo(() => S.yearRows(runs), [runs]), main = rows[0].y, best = [...rows].filter(r => r.y !== main).sort((a, b) => b.km - a.km)[0]?.y ?? main
  const [other, setOther] = useState(best), [by, setBy] = useState<'week' | 'month'>('week')
  const curves = useMemo(() => rows.map(r => ({ y: r.y, v: S.yearCurve(runs, r.y, r.y === Number(today.slice(0, 4)) ? today : undefined) })).filter(c => c.v.length), [rows, runs, today])
  const bars = useMemo(() => S.table(runs, by, by === 'week' ? weekStart(addDays(today, -7 * 51)) : monthsBack(today, 24), today, l).slice().reverse(), [runs, by, today, l]), top = Math.max(1, ...rows.flatMap(r => r.months))
  return <><Bar tab="volume" /><div className="stg">
    <Card title="Years compared" side={<><Key items={[['coral', String(main)]]} /><label className="row tight"><u className="k blue" /><select className="stsel" aria-label="Compare with" value={other} onChange={e => setOther(Number(e.target.value))}>{rows.filter(r => r.y !== main).map(r => <option key={r.y} value={r.y}>{r.y}</option>)}</select></label></>}><YearCurves curves={curves} main={main} other={other} onPick={y => y !== main && setOther(y)} /></Card>
    <Card title={by === 'week' ? 'Distance per week' : 'Distance per month'} side={<Tabs label="Bars" value={by} onChange={setBy} options={[['week', '52 weeks'], ['month', '25 months']]} />}>
      <Columns fmt={km} label="Distance" items={bars.map((r, i) => ({ key: r.key, v: r.km, hot: false, title: by === 'week' ? `${short(r.from)} to ${short(r.to)}` : monthName(r.from), tick: by === 'month' ? (r.from.slice(5, 7) === '01' ? r.from.slice(0, 4) : MONTHS[Number(r.from.slice(5, 7)) - 1]) : i === 0 || bars[i - 1].from.slice(5, 7) !== r.from.slice(5, 7) ? MONTHS[Number(r.from.slice(5, 7)) - 1] : undefined, rows: [['Distance', `${km(r.km)} km`], ['Runs', String(r.runs)], ['Time', hours(r.sec)]] }))} /></Card>
    <Card title="Every month"><div className="stscroll"><table className="heat months"><thead><tr><th />{MONTHS.map(m => <th key={m}>{m}</th>)}<th style={{ width: 62 }}>Total</th></tr></thead><tbody>{rows.map(r => <tr key={r.y}><th>{r.y}</th>{r.months.map((v, m) => <td key={m} style={heat(v / top)} data-tip={`${km(v)} km\n${MONTHS_LONG[m]} ${r.y}`}>{v > 0 ? Math.max(1, Math.round(v)) : ''}</td>)}<td className="sum">{int(r.km)}</td></tr>)}</tbody></table></div></Card>
    <Card title="Year by year"><div className="stscroll" tabIndex={0}><table className="sttable"><thead><tr><th>Year</th><th>Distance</th><th>Runs</th><th>Days</th><th>Time</th><th>Pace</th><th>Heart rate</th><th>Climb</th><th>Longest</th></tr></thead><tbody>{rows.map(r => <tr key={r.y}><th>{r.y}</th><td><b>{int(r.km)} km</b></td><td>{r.runs}</td><td>{r.days}</td><td>{hours(r.sec)}</td><td>{r.pace ? `${pace(r.pace)} /km` : '—'}</td><td>{r.hr ? `${Math.round(r.hr)} bpm` : '—'}</td><td>{int(r.elev)} m</td><td>{km(r.longest)} km</td></tr>)}</tbody></table></div></Card>
  </div></>
}

/* ---- intensity ---- */
const SLOWEST = 720
const PACE_NAMES = ['Slower than 6:30', '6:00 to 6:30', '5:30 to 6:00', '5:00 to 5:30', '4:30 to 5:00', '4:00 to 4:30', '3:30 to 4:00', 'Faster than 3:30']
function Intensity({ l }: { l: S.Limits }) {
  const { runs, today, ceil } = useApp(), [span, setSpan] = useState<Span>('365')
  const from = span === 'all' ? '0000' : addDays(today, -Number(span)), mine = useMemo(() => runs.filter(r => dateOf(r) >= from), [runs, from])
  const z = useMemo(() => S.zones(mine, l), [mine, l]), p = useMemo(() => S.paceZones(mine), [mine]), zt = z.zones.reduce((n, x) => n + x.sec, 0), pt = p.sec.reduce((a, b) => a + b, 0)
  const timed = useMemo(() => mine.filter(r => r.km >= 1 && r.sec > 0).map(r => ({ r, p: r.sec / r.km })), [mine]), shown = timed.filter(x => x.p <= SLOWEST && x.p >= 165), hid = timed.length - shown.length
  const over = useMemo(() => {
    if (!shown.length) return null
    const start = dateOf(shown.reduce((a, b) => (a.r.start < b.r.start ? a : b)).r), dates = range(start, today), at = new Map(dates.map((d, i) => [d, i])), pts = shown.map(x => ({ i: at.get(dateOf(x.r))!, v: x.p })).sort((a, b) => a.i - b.i)
    const line = dates.map((): number | null => null); S.monthPoints(mine, start, today).forEach(q => { const i = at.get(`${q.m.slice(0, 7)}-15`); if (i != null && q.pace && q.pace <= SLOWEST) line[i] = q.pace })
    return { dates, panels: [{ h: 250, pace: true, invert: true, fmt: pace, series: [{ name: 'Run', hue: 'coral', pts }, { name: 'Month', hue: 'coral', v: line, gap: 32 }] }] as Panel[] }
  }, [shown.length, mine, today]) // eslint-disable-line
  const dots = useMemo(() => shown.filter(x => x.r.hr).map(({ r, p }) => ({ id: r.id, x: r.hr!, y: p, hot: dateOf(r) >= addDays(today, -60), title: dateLong(dateOf(r)), rows: [['Pace', `${pace(p)} /km`], ['Heart rate', `${r.hr} bpm`], ['Distance', `${km(r.km)} km`]] as [string, string][] })), [shown.length, mine]) // eslint-disable-line
  const maf = useMemo(() => {
    const full = runs.filter(r => r.hist), first = full.length ? dateOf(full.reduce((a, b) => (a.start < b.start ? a : b))) : today, n = Math.min(120, (Number(today.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(first.slice(5, 7)))
    const by = Map.groupBy(full, r => r.start.slice(0, 7)), dates = Array.from({ length: n + 1 }, (_, i) => monthsBack(today, n - i)), v = dates.map(d => mafPace(by.get(d.slice(0, 7)) ?? [], ceil, 900))
    return { dates, n: v.filter(x => x != null).length, panels: [{ h: 312, pace: true, invert: true, fmt: pace, series: [{ name: 'MAF pace', hue: 'blue', v, gap: 3 }] }] as Panel[] }
  }, [runs, ceil, today])
  const cover = (n: number) => <span className="muted small">{n} of {mine.length} runs</span>
  return <><Bar tab="intensity"><Tabs label="Period" value={span} onChange={setSpan} options={SPANS} /></Bar><div className="stg">
    <Card title="Heart-rate zones" className="s6 fill" side={<><Key items={[['coral', `Over ${ceil}`]]} />{cover(z.runs)}</>}>{zt ? <BarRows rows={z.zones.map((x, i) => ({ key: String(x.z), name: <>Zone {x.z}<small>{i === 0 ? `under ${x.to}` : i === 4 ? `${x.from} and over` : `${x.from}–${x.to}`}</small></>, part: x.sec, value: pct(x.sec / zt), sub: zoneTime(x.sec), hue: x.from > ceil ? 'coral' : 'blue', over: overIn(mine, x, ceil) }))} /> : <None>The recordings of these runs are still being read.</None>}</Card>
    <Card title="Pace zones" className="s6 fill" side={cover(p.runs)}>{pt ? <BarRows rows={p.sec.map((sec, i) => ({ key: String(i), name: PACE_NAMES[i], part: sec, value: sec / pt < 0.005 && sec > 0 ? '<1%' : pct(sec / pt), sub: zoneTime(sec) }))} /> : <None>The recordings of these runs are still being read. This fills in after the next syncs.</None>}</Card>
    <Card title="Pace over time" side={<Key items={[['', 'One run'], ['coral', 'Average per month']]} />}>{over ? <TimeChart dates={over.dates} panels={over.panels} label="Pace per run and per month" /> : <None>No runs in this period.</None>}{hid > 0 && <p className="stnote">{hid} {hid === 1 ? 'run' : 'runs'} slower than {pace(SLOWEST)} /km not shown</p>}</Card>
    <Card title="Pace against heart rate" className="s7 fill" side={<Key items={[['coral', 'Past 60 days'], ['blue faded', 'Earlier']]} />}><Scatter dots={dots} fx={v => String(v)} fy={pace} xName="bpm" onOpen={openRun} /></Card>
    <Card title="MAF pace by month" className="s5 fill" side={<span className="muted small" data-tip={`MAF pace\nPace while your heart was between ${ceil - 10} and ${ceil}, after the warm-up. Faster at the same heart rate means a stronger base.`} tabIndex={0}>{ceil - 10}–{ceil} bpm</span>}>{maf.n > 1 ? <TimeChart dates={maf.dates} panels={maf.panels} when={monthName} label="Pace inside the MAF band by month" /> : <None>Needs two months with five minutes of running in your band.</None>}</Card>
  </div></>
}

/* ---- technique ---- */
const TECH: { k: keyof Form | 'cad'; name: string; hue: string; unit: string; fmt: (v: number) => string; tip: string }[] = [
  { k: 'cad', name: 'Cadence', hue: 'coral', unit: 'spm', fmt: int, tip: 'Steps a minute, both feet' }, { k: 'stride', name: 'Stride length', hue: 'blue', unit: 'm', fmt: v => v.toFixed(2), tip: 'Distance covered with each step' },
  { k: 'contact', name: 'Ground contact', hue: 'aqua', unit: 'ms', fmt: int, tip: 'Time a foot stays on the ground. Shorter is usually quicker' }, { k: 'bounce', name: 'Vertical oscillation', hue: 'pink', unit: 'cm', fmt: one, tip: 'How far your body moves up and down' },
  { k: 'ratio', name: 'Vertical ratio', hue: 'yellow', unit: '%', fmt: one, tip: 'Up and down movement against stride length. Lower is more economical' }, { k: 'power', name: 'Power', hue: 'coral', unit: 'W', fmt: int, tip: 'Running power measured by the watch' },
  { k: 'balance', name: 'Balance, left foot', hue: 'green', unit: '%', fmt: one, tip: 'Share of ground contact on the left foot. 50 is even' }, { k: 'temp', name: 'Temperature', hue: 'yellow', unit: '°C', fmt: int, tip: 'Measured at the wrist, so warmer than the air' }]
function Technique({ l }: { l: S.Limits }) {
  const { runs, today } = useApp(), [span, setSpan] = useState<'23' | '47' | 'all'>('23'), first = runs.reduce((a, r) => (r.cad && r.start < a ? r.start : a), today).slice(0, 7) + '-01'
  const charts = useMemo(() => {
    const start = span === 'all' ? first : monthsBack(today, Number(span)) < first ? first : monthsBack(today, Number(span)), rows = S.table(runs, 'month', start, today, l).slice().reverse(), dates = rows.map(r => r.from)
    return TECH.map(t => { const v = rows.map(r => (t.k === 'cad' ? r.cad : r.form[t.k]) ?? null), real = v.filter((x): x is number => x != null); return { ...t, dates, n: real.length, last: real.at(-1), avg: mean(real), panels: [{ h: 170, fmt: v => String(Math.round(v * 100) / 100), series: [{ name: t.name, hue: t.hue, v, gap: 1, fmt: (x: number) => `${t.fmt(x)} ${t.unit}` }] }] as Panel[] } }).filter(t => t.n > 0)
  }, [runs, span, first, today, l]), missing = TECH.length - charts.length
  return <><Bar tab="technique"><Tabs label="Period" value={span} onChange={setSpan} options={[['23', '2 years'], ['47', '4 years'], ['all', 'All']]} /></Bar><div className="stg">
    {charts.map((c, i) => <Card key={c.k} title={c.name} className={cx(i === charts.length - 1 && i % 2 === 0 ? '' : 's6', 'fill')}><p className="metric" data-tip={`${c.name}\n${c.tip}`} tabIndex={0}>{c.fmt(c.last!)}<small>{c.unit}</small><small>average {c.fmt(c.avg!)}</small></p>{c.n > 1 ? <TimeChart dates={c.dates} panels={c.panels} when={monthName} label={`${c.name} by month`} /> : <None>One month so far.</None>}</Card>)}
    {missing > 0 && <p className="stnote">{charts.length > 1 ? `Not recorded in this period: ${TECH.filter(t => !charts.some(c => c.k === t.k)).map(t => t.name.toLowerCase()).join(', ')}.` : 'Stride, ground contact, power and temperature appear once your run recordings have been read. This continues with each sync.'}</p>}
  </div></>
}

/* ---- habits ---- */
function Habits() {
  const { runs, today } = useApp(), [span, setSpan] = useState<Span>('all'), from = span === 'all' ? '0000' : addDays(today, -Number(span)), mine = useMemo(() => runs.filter(r => dateOf(r) >= from), [runs, from])
  const wh = useMemo(() => S.weekHour(mine), [mine]), most = Math.max(1, ...wh.flat()), dist = useMemo(() => S.distanceBins(mine), [mine]), pc = useMemo(() => S.paceBins(mine), [mine]), places = useMemo(() => S.places(mine).slice(0, 8), [mine]), e = useMemo(() => S.eddington(runs), [runs])
  const used = Array.from({ length: 24 }, (_, h) => h).filter(h => wh.some(d => d[h] > 0)), hs = used.length ? range24(used[0], used.at(-1)!) : [], order = [1, 2, 3, 4, 5, 6, 0]
  const busy = order.flatMap(d => hs.map(h => ({ d, h, n: wh[d][h] }))).sort((a, b) => b.n - a.n)[0], ed = e.counts.map((n, i) => ({ n, i })).slice(Math.max(1, e.n - 5), e.n + 7)
  return <><Bar tab="habits"><Tabs label="Period" value={span} onChange={setSpan} options={SPANS} /></Bar><div className="stg">
    <Card title="When you run" side={busy?.n > 0 && <span className="muted">most often {DAYS_LONG[busy.d]} at {busy.h}:00</span>}>{mine.length ? <table className="heat hours"><thead><tr><th />{hs.map(h => <th key={h}>{h % (hs.length > 14 ? 2 : 1) === 0 ? h : ''}</th>)}</tr></thead><tbody>{order.map(d => <tr key={d}><th>{DAYS[d]}</th>{hs.map(h => <td key={h} style={heat(wh[d][h] / most)} data-tip={`${wh[d][h]} ${wh[d][h] === 1 ? 'run' : 'runs'}\n${DAYS_LONG[d]}, ${h}:00 to ${h + 1}:00`} />)}</tr>)}</tbody></table> : <None>No runs in this period.</None>}</Card>
    <Card title="How far" className="s6 fill"><Columns fmt={int} label="Runs per distance" items={dist.map(b => ({ key: String(b.from), v: b.n, tick: String(b.from), title: `${km(b.from)} to ${km(b.to)} km`, rows: [['Runs', String(b.n)], ['Total', `${km(b.km)} km`]] }))} /></Card>
    <Card title="How fast" className="s6 fill"><Columns fmt={int} label="Runs per pace" hue="blue" items={pc.map(b => ({ key: String(b.from), v: b.n, tick: b.from % 60 === 0 ? pace(b.from) : undefined, title: `${pace(b.from)} to ${pace(b.to)} /km`, rows: [['Runs', String(b.n)], ['Total', `${km(b.km)} km`]] }))} /></Card>
    <Card title="Where" className="s6 fill">{places.length ? <BarRows hue="green" rows={places.map(p => ({ key: p.name, name: p.name, part: p.km, value: `${int(p.km)} km`, sub: `${p.runs} ${p.runs === 1 ? 'run' : 'runs'}` }))} /> : <None>No places recorded.</None>}</Card>
    <Card title="Eddington number" className="s6 fill" side={<span className="muted small">all time</span>}><p className="metric" data-tip={`Eddington number\nYou have run at least ${e.n} km on at least ${e.n} days.`} tabIndex={0}>{e.n}<small>{e.need} more {e.need === 1 ? 'day' : 'days'} of {e.next} km for {e.next}</small></p>
      <Columns h={160} fmt={int} label="Days with at least this distance" hue="aqua" need={ed.map(x => x.i)} needName="Needed" items={ed.map(x => ({ key: String(x.i), v: x.n, tick: String(x.i), title: `${x.i} km or more`, rows: [['Days', String(x.n)]] }))} /></Card>
  </div></>
}
const range24 = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

/* ---- records ---- */
const metres = (m: number) => (m === 1609 ? '1 mile' : m === 21097 ? 'half marathon' : m < 1000 ? `${m} m` : `${m / 1000} km`)
const periodName = (k: string) => (k.length === 4 ? k : k.length === 7 ? monthName(`${k}-01`) : `Week of ${dateLong(k)}`)
function RecordsTab() {
  const { runs } = useApp(), r = useMemo(() => S.records(runs), [runs]), segs = useMemo(() => S.segments(runs).filter(s => s.top.length), [runs]), read = useMemo(() => runs.filter(x => x.bests).length, [runs])
  const act = (name: string, a: Activity | null, v: (a: Activity) => string) => a && { name, value: v(a), sub: dateLong(dateOf(a)), id: a.id }, per = (name: string, p: S.Period | null) => p && { name, value: `${km(p.km)} km`, sub: periodName(p.key), id: 0 }
  const span = (name: string, s: { n: number; from: string; to: string } | null, unit: string) => s && { name, value: `${s.n} ${unit}`, sub: `${s.from.slice(0, 4) === s.to.slice(0, 4) ? short(s.from) : dateLong(s.from)} to ${dateLong(s.to)}`, id: 0 }
  const items = [act('Longest run', r.longest, a => `${km(a.km)} km`), act('Longest time', r.longestTime, a => clock(a.sec)), act('Most climb', r.climb, a => `${int(a.elev ?? 0)} m`), per('Biggest week', r.topWeek), per('Biggest month', r.topMonth), per('Biggest year', r.topYear), span('Days in a row', r.dayStreak, 'days'), span('Weeks in a row', r.weekStreak, 'weeks')].filter(x => !!x)
  return <><Bar tab="records" /><div className="stg">
    <div className="streclist">{items.map(x => x.id ? <button type="button" key={x.name} className="card" onClick={() => openRun(x.id)}><span>{x.name}</span><b>{x.value}</b><small>{x.sub}</small></button> : <section key={x.name} className="card"><span>{x.name}</span><b>{x.value}</b><small>{x.sub}</small></section>)}</div>
    {segs.map(s => <section key={s.m} className="card seg s4 fill"><h3>Fastest {metres(s.m)}</h3><ol className="seglist">{s.top.map((t, i) => <li key={t.id}><button type="button" onClick={() => openRun(t.id)}><i>{i + 1}</i><b>{clock(t.sec)}</b><span className="muted">{pace(t.sec / (s.m / 1000))} /km</span><small>{dateLong(t.d)}</small></button></li>)}</ol></section>)}
    {!segs.length && <Card title="Fastest stretches"><None>The recordings of your runs are still being read. Your best 1, 5 and 10 km appear here after the next syncs.</None></Card>}
    {r.bests.length > 0 && !segs.length && <Card title="Fastest whole runs"><div className="stscroll"><table className="sttable"><thead><tr><th>Run</th><th>Pace</th><th>Distance</th><th>Time</th><th>Date</th></tr></thead><tbody>{r.bests.map(b => <tr key={b.label}><th><button type="button" className="link" onClick={() => openRun(b.id)}>{b.label.replace(/^Fastest whole run of /, '')}</button></th><td><b>{pace(b.pace)} /km</b></td><td>{km(b.km)} km</td><td>{clock(b.sec)}</td><td>{dateLong(b.d)}</td></tr>)}</tbody></table></div></Card>}
    <p className="stnote">{read < runs.length ? `Fastest stretches come from ${read} of ${runs.length} runs read so far. ` : ''}GPS errors can make a record look faster than it was.</p>
  </div></>
}

/* ---- table ---- */
type By = 'week' | 'month' | 'year'
const COLS: { name: string; unit?: string; tip?: string; get: (r: S.TableRow) => number | null | undefined; fmt: (v: number) => string }[] = [
  { name: 'Time', get: r => r.sec, fmt: clock }, { name: 'Pace', unit: '/km', get: r => r.pace, fmt: pace }, { name: 'Climb', unit: 'm', get: r => r.elev, fmt: int }, { name: 'Energy', unit: 'kcal', get: r => r.kcal, fmt: int },
  { name: 'Heart rate', unit: 'bpm', get: r => r.hr, fmt: int }, { name: 'Of highest', unit: '%', tip: 'Of highest\nAverage heart rate as a share of your highest', get: r => r.hrPct, fmt: int }, { name: 'Highest', unit: 'bpm', get: r => r.maxHr, fmt: int },
  { name: 'VO2max', tip: 'VO2max\nEstimated from pace and heart rate', get: r => r.vo, fmt: one }, { name: 'Watch VO2max', get: r => r.garmin, fmt: v => String(Math.round(v * 10) / 10) }, { name: 'Load', tip: 'Load\nTime at heart rate, harder minutes count more. Also called TRIMP', get: r => r.load, fmt: int },
  { name: 'Cadence', unit: 'spm', get: r => r.cad, fmt: int }, { name: 'Power', unit: 'W', get: r => r.form.power, fmt: int }, { name: 'Stride', unit: 'm', get: r => r.form.stride, fmt: v => v.toFixed(2) }, { name: 'Contact', unit: 'ms', get: r => r.form.contact, fmt: int },
  { name: 'Oscillation', unit: 'cm', get: r => r.form.bounce, fmt: one }, { name: 'Ratio', unit: '%', get: r => r.form.ratio, fmt: one }, { name: 'Left foot', unit: '%', get: r => r.form.balance, fmt: one }, { name: 'Temp.', unit: '°C', get: r => r.form.temp, fmt: int }]
function TableTab({ l }: { l: S.Limits }) {
  const { runs, today } = useApp(), [what, setWhat] = useState<'runs' | 'body'>('runs'), [by, setBy] = useState<By>('month'), [period, setPeriod] = useState('12'), first = dateOf(runs.reduce((a, b) => (a.start < b.start ? a : b))), years = [...new Set(runs.map(r => r.start.slice(0, 4)))].sort().reverse()
  const rows = useMemo(() => {
    const start = by === 'year' || period === 'all' ? first : period.length === 4 ? `${period}-01-01` : by === 'week' ? weekStart(addDays(today, -7 * 11)) : monthsBack(today, 11), end = by !== 'year' && period.length === 4 && `${period}-12-31` < today ? `${period}-12-31` : today
    return S.table(runs, by, start, end, l)
  }, [runs, by, period, today, l, first]), cols = COLS.filter(c => rows.some(r => { const v = c.get(r); return v != null && v > 0 }))
  const name = (r: S.TableRow) => (by === 'year' ? r.from.slice(0, 4) : by === 'month' ? (period.length === 4 ? MONTHS_LONG[Number(r.from.slice(5, 7)) - 1] : `${MONTHS[Number(r.from.slice(5, 7)) - 1]} ${r.from.slice(0, 4)}`) : `${short(r.from)} – ${short(r.to)}`)
  const kind = <Tabs label="Numbers" value={what} onChange={setWhat} options={[['runs', 'Runs'], ['body', 'Health']]} />
  if (what === 'body') return <><Bar tab="table">{kind}</Bar><div className="stg"><BodyTable /></div></>
  return <><Bar tab="table">{kind}</Bar><div className="stg"><Card title="All numbers" side={<><Tabs label="Rows" value={by} onChange={setBy} options={[['week', 'Weeks'], ['month', 'Months'], ['year', 'Years']]} />{by !== 'year' && <select className="stsel" aria-label="Period" value={period} onChange={e => setPeriod(e.target.value)}><option value="12">Last 12 {by}s</option>{years.map(y => <option key={y} value={y}>{y}</option>)}<option value="all">All</option></select>}</>}>
    <div className="stscroll" tabIndex={0} aria-label="Table, scrolls sideways"><table className="sttable"><thead><tr><th>{by === 'week' ? 'Week' : by === 'month' ? 'Month' : 'Year'}</th><th>Runs</th><th>Distance<small>km</small></th>{cols.map(c => <th key={c.name} data-tip={c.tip}>{c.name}{c.unit && <small>{c.unit}</small>}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => { const old = rows[i + 1], part = r.to > today || (diffDays(r.from, today) >= 0 && r.to >= today), change = old && old.km >= 5 && r.km > 0 && !part ? Math.round((r.km / old.km - 1) * 100) : null
        return <tr key={r.key} className={r.runs ? '' : 'zero'}><th>{name(r)}</th><td>{r.runs || '—'}</td><td>{r.runs ? <><b>{km(r.km)}</b>{change != null && <small>{change > 0 ? '+' : ''}{change}%</small>}</> : '—'}</td>{cols.map(c => { const v = r.runs ? c.get(r) : null; return <td key={c.name}>{v != null && (v > 0 || c.name === 'Climb') ? c.fmt(v) : '—'}</td> })}</tr> })}</tbody></table></div>
  </Card></div></>
}
