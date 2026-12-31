import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ArrowsClockwise, Barbell, Quotes, BatteryMedium, Bed, CalendarBlank, CaretLeft, CaretRight, CheckCircle, Circle, Footprints, Heartbeat, ImageSquare, Moon, PencilSimple, Pulse, SlidersHorizontal, WaveSine, XCircle } from '@phosphor-icons/react'
import type { Activity, Day } from '../../shared/types.ts'
import { addDays, DAYS, DAYS_LONG, range, short, weekday, weekStart } from '../../shared/dates.ts'
import { BAND, dateOf, isUnder, split } from '../../shared/maf.ts'
import { KIND_NAME, kmOn, statusOf } from '../../shared/plan.ts'
import { hm, normal, recovery, type DayKey } from '../../shared/recovery.ts'
import { useApp } from '../store.tsx'
import { Btn, Calendar, Card, cx, IconBtn, Modal } from '../ui.tsx'
import { Spark } from '../charts.tsx'
import { clock, int, km, pace } from '../format.ts'
import { dist, PACED, titleOf } from '../picture.ts'
import { useTracks } from '../tracks.ts'
import { go } from '../shell.tsx'
import { PageHead } from '../head.tsx'
import { DayPicture, longDate, SPORT_ICON } from './picture.tsx'
import { INFO, nearRace } from '../../shared/coach.ts'
import { Profile, useCoach } from '../coach.tsx'
import { quoteFor } from '../quotes.ts'
import { FeelRow, ScoreCard } from '../track.tsx'
import { homeOf, HomeSheet, type Block } from '../home.tsx'
import { SurpriseNote } from '../planmore.tsx'
import { ScoresCard } from '../scores.tsx'
import { YearMap } from '../yearmap.tsx'
import { WeekCard } from './review.tsx'
import { WeightCard } from './tracking.tsx'
import { SleepSheet } from '../sleepadd.tsx'
import { GymToday, useGymDay } from '../gymday.tsx'
import { dayLong, DaySheet, KIND_HUE, KIND_ICON } from './shared.tsx'

const NOW = { ready: 'Ready to run', easier: 'Go easier today', rest: 'Rest or walk today', unknown: 'No recovery data yet' }
const THEN = { ready: 'Well recovered', easier: 'Partly recovered', rest: 'Low recovery', unknown: 'No recovery data' }
const SIGN = { sleep: Moon, hrv: Pulse, rhr: Heartbeat }
export const HUE = { run: 'coral', ride: 'green', walk: 'blue', gym: 'yellow', football: 'aqua', other: 'pink' }

/** A line from an athlete, a new one every day. */
function QuoteCard({ d }: { d: string }) {
  const [more, setMore] = useState(0), q = quoteFor(d, more)
  return <figure className="card quote"><Quotes size={40} weight="fill" aria-hidden /><div key={q.text}><blockquote>{q.text}</blockquote><figcaption data-tip={`${q.who}\n${q.from}`} tabIndex={0}><b>{q.who}</b> {q.what}</figcaption></div><IconBtn label="Another quote" onClick={() => setMore(n => n + 1)}><ArrowsClockwise /></IconBtn></figure>
}
/** The week around the day, with a filled circle where something was recorded. */
function WeekStrip({ d, byDay, to }: { d: string; byDay: Map<string, Activity[]>; to: (d: string) => void }) {
  const { today } = useApp(), w = weekStart(d)
  return <ol className="wstrip">{range(w, addDays(w, 6)).map(x => { const xs = byDay.get(x) ?? [], ran = xs.filter(a => a.sport === 'run').reduce((n, a) => n + a.km, 0)
    return <li key={x}><button type="button" disabled={x > today} aria-current={x === d ? 'date' : undefined} aria-label={`${dayLong(x)}${xs.length ? `, ${xs.length} ${xs.length === 1 ? 'activity' : 'activities'}` : ''}`} className={cx(ran > 0 ? 'ran' : xs.length > 0 && 'did')} onClick={() => to(x)}><small>{DAYS[weekday(x)]}</small><b>{Number(x.slice(8))}</b><i>{ran > 0 ? `${km(ran)} km` : xs.length ? titleOf(xs[0]) : ''}</i></button></li> })}</ol>
}
function Route({ shape, thin }: { shape: number[]; thin?: boolean }) {
  const xs = shape.filter((_, i) => i % 2 === 0), ys = shape.filter((_, i) => i % 2 === 1), w = Math.max(...xs), h = Math.max(...ys)
  return <svg className="route" viewBox={`-40 -40 ${w + 80} ${h + 80}`} role="img" aria-label="Route shape"><polyline points={xs.map((x, i) => `${x},${ys[i]}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={thin ? 1.2 : 4} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
}
export function Act({ a, shape, onPicture, note }: { a: Activity; shape?: number[] | null; onPicture: () => void; note?: string }) {
  const { ceil } = useApp(), I = SPORT_ICON[a.sport], p = a.sport === 'run' ? split(a, ceil) : null, u = a.sport === 'run' ? isUnder(a, ceil) : null, way = a.km >= 0.1
  const facts: [string, string, string][] = [...(way ? [['Distance', dist(a), 'km'] as [string, string, string]] : []), ['Time', clock(a.sec), ''], ...(way && PACED.has(a.sport) ? [a.sport === 'ride' ? ['Speed', (a.km / (a.sec / 3600)).toFixed(1), 'km/h'] as [string, string, string] : ['Pace', pace(a.sec / a.km), '/km'] as [string, string, string]] : []), ...(a.hr ? [['Average heart rate', String(a.hr), 'bpm'] as [string, string, string]] : []), ...(a.kcal ? [['Calories', int(a.kcal), 'kcal'] as [string, string, string]] : [])]
  return <article className="act" style={{ ['--c' as string]: `var(--${HUE[a.sport]}-mark)` }}>
    <header><span className={cx('blob lg', HUE[a.sport])}><I size={26} /></span><div><h2>{a.name}</h2><p className="muted">{titleOf(a)}, {a.start.slice(11, 16)}{note && `. ${note}`}</p></div>{u !== null && <UnderTag u={u} />}</header>
    <div className="act-b"><dl className="facts">{facts.map(([k, v, unit]) => <div key={k}><dt>{k}</dt><dd>{v}{unit && <small>{unit}</small>}</dd></div>)}</dl>{shape && <Route shape={shape} thin={a.sport === 'football'} />}</div>
    {p && <div><div className="share">{([['low', p.below], ['in', p.band], ['over', p.above]] as const).map(([c, v]) => v > 0 && <i key={c} className={c} style={{ flexGrow: v }} />)}</div>
      <ul className="legend inline"><li><u className="k low" />Below {ceil - BAND}: {int(p.below / 60)} min</li><li><u className="k blue" />In the band: {int(p.band / 60)} min</li><li><u className="k coral" />Over {ceil}: {int(p.above / 60)} min</li></ul></div>}
    <FeelRow a={a} />
    <div className="row">{!location.hash.startsWith('#/activities') && <Btn onClick={() => go(a.sport === 'run' ? 'runs' : 'activities', String(a.id))}>Full details<ArrowRight weight="bold" size={15} /></Btn>}<Btn onClick={onPicture}><ImageSquare />Share</Btn></div>
  </article>
}
/** Seven days up to this one, with this one lit. `low` turns the bars into ranges. */
function Bars({ days, hue, max }: { days: { d: string; v?: number; low?: number }[]; hue: string; max: number }) {
  return <span className="bars" aria-hidden="true">{days.map((x, i) => <span key={x.d}><i className={cx(i === days.length - 1 && 'on')} style={{ height: `${x.v ? Math.max(4, ((x.v - (x.low ?? 0)) / max) * 100) : 0}%`, bottom: `${((x.low ?? 0) / max) * 100}%`, ['--c' as string]: `var(--${hue}-mark)`, ['--p' as string]: `var(--${hue})` }} /><em>{DAYS[weekday(x.d)][0]}</em></span>)}</span>
}
const stressWord = (v: number) => (v <= 25 ? 'resting level' : v <= 50 ? 'low' : v <= 75 ? 'medium' : 'high')

function Health({ d, days }: { d: string; days: Day[] }) {
  const { today, state } = useApp(), off = homeOf(state.settings).off, by = useMemo(() => new Map(days.map(x => [x.d, x])), [days]), x = by.get(d), week = range(addDays(d, -6), d), two = range(addDays(d, -13), d), live = d === today
  const seq = (k: DayKey, low?: 'bbMin') => week.map(q => ({ d: q, v: by.get(q)?.[k], low: low && by.get(q)?.[low] })), top = (k: DayKey) => Math.max(1, ...week.map(q => by.get(q)?.[k] ?? 0)), usual = (k: DayKey, unit: string) => { const n = normal(days, k, d); return n ? `usual ${int(n.lo)}–${int(n.hi)}${unit}` : '' }
  const mean = (k: DayKey) => { const v = range(addDays(d, -7), addDays(d, -1)).map(q => by.get(q)?.[k]).filter((n): n is number => n != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }, avg = mean('steps')
  const cards = [
    { id: 'steps', name: 'Steps', icon: Footprints, hue: 'green', v: x?.steps != null ? int(x.steps) : null, u: '', sub: live ? 'so far today' : avg ? `average ${int(avg)}` : '', viz: <Bars days={seq('steps')} hue="green" max={top('steps')} /> },
    { id: 'sleep', name: 'Sleep', icon: Bed, hue: 'pink', v: x?.sleep ? hm(x.sleep) : null, u: '', sub: x?.own ? 'added by you' : x?.score ? `sleep score ${x.score}` : '', viz: <Bars days={seq('sleep')} hue="pink" max={top('sleep')} /> },
    { id: 'battery', name: 'Body Battery', icon: BatteryMedium, hue: 'blue', v: x?.bbMax != null ? int(x.bbMax) : null, u: '', sub: x?.bbMin != null ? `lowest ${x.bbMin}` : '', viz: <Bars days={seq('bbMax', 'bbMin')} hue="blue" max={100} /> },
    { id: 'stress', name: 'Stress', icon: WaveSine, hue: 'yellow', v: x?.stress ? int(x.stress) : null, u: '', sub: x?.stress ? stressWord(x.stress) : '', viz: <Bars days={seq('stress')} hue="yellow" max={100} /> },
    { id: 'rhr', name: 'Resting heart rate', icon: Heartbeat, hue: 'coral', v: x?.rhr ? int(x.rhr) : null, u: 'bpm', sub: usual('rhr', ''), viz: <Spark values={two.map(q => by.get(q)?.rhr ?? null)} hue="coral" /> },
    { id: 'hrv', name: 'HRV', icon: Pulse, hue: 'aqua', v: x?.hrv ? int(x.hrv) : null, u: 'ms', sub: usual('hrv', ''), viz: <Spark values={two.map(q => by.get(q)?.hrv ?? null)} hue="aqua" /> },
  ].filter(x => !off.has(x.id))
  const [add, setAdd] = useState(false), gap = (c: { id: string; v: string | null }) => c.id === 'sleep' && !c.v
  if (!cards.length) return null
  if (days[0] && d < days[0].d) return <Card title="Health"><p className="muted">Your health history in this app starts on {longDate(days[0].d)}. Activities go back further.</p></Card>
  return <div className="stats daystats">{add && <SleepSheet d={d} onClose={() => setAdd(false)} />}{cards.map(c => <button type="button" key={c.name} className="card stat" onClick={() => (gap(c) ? setAdd(true) : go('health'))} aria-label={`${c.name}: ${c.v ?? 'not recorded'} ${c.v ? c.u : ''}. ${gap(c) ? 'Add it yourself' : 'Open Health'}`}><span className="stat-h"><span className={cx('blob', c.hue)}><c.icon /></span>{c.name}</span><span className="stat-b"><span><b>{c.v ?? '—'}{c.v && c.u && <small>{c.u}</small>}</b><i>{c.v ? c.sub : gap(c) ? 'tap to add' : 'not recorded'}</i></span>{c.viz}</span></button>)}</div>
}

/** One day at a time, like the day view in Garmin Connect. The address holds the day, so the browser's Back button works too. */
export function Today({ arg }: { arg: string }) {
  const { state, plan, runs, today, data, update, sync, syncing, mode } = useApp(), s = state.settings
  const [asked, jump] = arg.split('.'), d = /^\d{4}-\d\d-\d\d$/.test(asked) && asked <= today ? asked : today, live = d === today
  const [edit, setEdit] = useState(false), [cal, setCal] = useState(false), [home, setHome] = useState(false), pic = useRef<HTMLDivElement>(null), { order, off } = homeOf(s), [show, setShow] = useState(jump === 'picture'), picOn = !off.has('share') || show
  const to = (x: string) => go('today', x >= today ? '' : x), toPicture = () => { setShow(true); setTimeout(() => pic.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }
  useEffect(() => { if (jump === 'picture') { setShow(true); setTimeout(() => pic.current?.scrollIntoView({ block: 'start' }), 60) } }, [arg]) // eslint-disable-line
  const byDay = useMemo(() => { const m = new Map<string, Activity[]>(); for (const a of data.activities) if (a.sec >= 60) { const k = dateOf(a); m.set(k, [...(m.get(k) ?? []), a]) } return m }, [data.activities])
  const acts = useMemo(() => [...(byDay.get(d) ?? [])].sort((a, b) => a.start.localeCompare(b.start)), [byDay, d]), tracks = useTracks(acts), first = data.activities.at(-1) ? dateOf(data.activities.at(-1)!) : today, before = useMemo(() => [...byDay.keys()].filter(x => x < d).sort().at(-1), [byDay, d])
  const x = plan.byDate.get(d), planned = x && d >= s.started ? x : undefined, ran = kmOn(runs, d), st = planned ? statusOf(planned, runs, today) : 'rest', rec = useMemo(() => recovery(data.days, d, s.sleepGoal), [data.days, d, s.sleepGoal]), thin = !live && rec.factors.filter(f => f.state !== 'none').length === 1 // one number does not make a verdict
  const gymOf = useGymDay(), gym = planned && !planned.paused ? gymOf(d) : null, workoutDay = !!gym && !planned?.km && ran < 0.5
  const next = [...plan.byDate.values()].find(v => v.d > d && !v.paused && (v.km > 0 || !!gymOf(v.d))), nextGym = next && !next.km ? gymOf(next.d) : null, { gear, ids, work } = useCoach(), w = planned ? work(planned) : null, title = (v: { d: string; kind: keyof typeof KIND_NAME }) => (v.kind === 'race' ? nearRace(state.plan, v.d)?.name : INFO[ids.get(v.d) ?? 'easy'].name) ?? KIND_NAME[v.kind], done = st === 'done' || st === 'extra' || ran > 0.5, easeOff = live && st === 'todo' && !!planned && planned.km > 0 && (rec.level === 'rest' || rec.level === 'easier')
  const total = acts.reduce((n, a) => ({ km: n.km + a.km, sec: n.sec + a.sec, kcal: n.kcal + (a.kcal ?? 0) }), { km: 0, sec: 0, kcal: 0 }), PI = workoutDay ? Barbell : KIND_ICON[planned?.kind ?? 'off'], one = acts.length === 1

  const planText = !planned || planned.paused ? '' : planned.km > 0 ? `Plan: ${title(planned).toLowerCase()} of ${km(planned.km)} km${live ? '' : st === 'missed' ? ', missed' : done ? ', done' : ''}` : gym ? `Plan: ${gym.name.toLowerCase()} at the gym${gym.went ? ', done' : ''}` : 'Plan: day off'
  const blocks: Record<Block, ReactNode> = {
    quote: <QuoteCard d={d} />, scores: live && <ScoresCard />,
    day: <>
      <section className="card todaycard">
        <div className="today-l">
          {one ? <Act a={acts[0]} shape={tracks.get(acts[0].id)?.shape} onPicture={toPicture} note={planText} /> : acts.length > 0 || !live ? <><div className="today-top"><div><h2>{acts.length ? `${acts.length} activities` : 'No activity'}</h2><p>{planText || (acts.length ? 'Recorded by your watch' : 'Nothing was recorded on this day')}</p></div></div>
            {acts.length > 0 ? <><p className="hero">{total.km >= 0.1 ? km(total.km) : clock(total.sec)}{total.km >= 0.1 && <span>km</span>}</p><p className="sub">{total.km >= 0.1 && `${clock(total.sec)} in total`}{total.kcal > 0 && `${total.km >= 0.1 ? ', ' : ''}${int(total.kcal)} kcal`}</p></> : before && <div className="row"><Btn onClick={() => to(before)}>Go to {short(before)}, your last activity before</Btn></div>}</>
          : <><div className="today-top"><span className={cx('blob lg', workoutDay ? 'yellow' : KIND_HUE[planned?.kind ?? 'off'])}><PI size={24} /></span><div><h2>{planned?.paused ? 'Plan paused' : workoutDay ? gym.name : planned ? title(planned) : 'Day off'}</h2><p>{workoutDay && gym.done ? 'Workout done. Well done' : 'Nothing recorded yet today'}</p></div></div>
            {planned && planned.km > 0 && !planned.paused ? <><p className="hero">{km(planned.km)}<span>km</span></p><p className="sub">About {w!.min} minutes, main part at {Math.round(w!.lo)} to {Math.round(w!.hi)} bpm</p><Profile w={w!} g={gear} big /><SurpriseNote d={d} /></>
            : workoutDay ? <GymToday d={d} />
            : <><p className="hero words">{planned?.paused ? 'Your plan is on hold' : 'Rest well'}</p><p className="sub">{nextGym ? `Next: ${nextGym.name.toLowerCase()} at the gym on ${dayLong(nextGym.d)}` : next ? `Next: ${title(next).toLowerCase()} of ${km(next.km)} km on ${dayLong(next.d)}` : ''}</p></>}
            <div className="row">{planned && planned.km > 0 && !planned.paused && <Btn onClick={() => go('plan')}>See every step</Btn>}{planned && planned.kind !== 'race' && <Btn onClick={() => setEdit(true)}><PencilSimple />Change today</Btn>}{before && <Btn onClick={() => to(before)}>Last activity, {short(before)}</Btn>}</div></>}
        </div>
        <div className={cx('recovery', thin ? 'unknown' : rec.level)}>
          <p className="rec-t" data-tip={'An estimate from the night before\nSleep, HRV and resting heart rate against your own usual range. Not a Garmin score, and not medical advice.'} tabIndex={0}>{thin ? 'Little recovery data' : (live ? NOW : THEN)[rec.level]}</p>
          <ul>{rec.factors.map(f => { const F = SIGN[f.key]; return <li key={f.key} className={f.state}><F /><span>{f.label}</span><b>{f.value}</b>{f.state === 'good' ? <CheckCircle aria-label="usual" /> : f.state === 'low' ? <XCircle aria-label="worse than usual" /> : <Circle weight="bold" aria-label="no data" />}</li> })}</ul>
          {easeOff && <div className="row">{rec.level === 'rest' && <Btn kind="white" onClick={() => update('Today is a day off', a => { a.plan.overrides[today] = { kind: 'off', km: 0 } })}>Take today off</Btn>}{planned!.km > 2 && <Btn kind="white" onClick={() => update('Shortened to 2 km', a => { a.plan.overrides[today] = { kind: 'easy', km: 2 } })}>Shorten to 2 km</Btn>}</div>}
        </div>
      </section>
      {acts.length > 1 && <div className="acts">{acts.map(a => <div className="card" key={a.id}><Act a={a} shape={tracks.get(a.id)?.shape} onPicture={toPicture} /></div>)}</div>}
    </>,
    score: acts.filter(a => a.sport === 'run').map(a => <ScoreCard key={a.id} a={a} />),
    week: live && <WeekCard />, health: <Health d={d} days={data.days} />, weight: live && <WeightCard small />, map: live && <YearMap />,
    share: null,
  }
  const list = order.filter(b => b === 'day' || (b === 'share' ? picOn : !off.has(b))), lead = list[0] === 'quote'
  return <>
    <PageHead title={<>{live ? 'Today' : DAYS_LONG[weekday(d)]}<small>{live ? `${DAYS_LONG[weekday(d)]}, ` : ''}{longDate(d)}</small></>}><IconBtn label="Open calendar" className="phoneonly" onClick={() => setCal(true)}><CalendarBlank /></IconBtn><IconBtn label="Choose your home page" onClick={() => setHome(true)}><SlidersHorizontal /></IconBtn>{!live && <Btn aria-label="Back to today" onClick={() => to(today)}><span className="wide-in">Back to today</span><span className="phone-in">Today</span></Btn>}{mode !== 'sample' && <Btn kind="main" className="syncbtn" aria-label="Sync now" onClick={sync} disabled={!!syncing}><ArrowsClockwise weight="bold" className={syncing ? 'turn' : ''} /><span className="wide-in">{syncing ? 'Syncing' : 'Sync now'}</span></Btn>}</PageHead>
    {lead && blocks.quote}
    <nav className="card daybar" aria-label="Choose a day"><IconBtn label="Day before" disabled={d <= first} onClick={() => to(addDays(d, -1))}><CaretLeft weight="bold" /></IconBtn><WeekStrip d={d} byDay={byDay} to={to} /><IconBtn label="Day after" disabled={live} onClick={() => to(addDays(d, 1))}><CaretRight weight="bold" /></IconBtn><IconBtn label="Open calendar" className="wideonly" onClick={() => setCal(true)}><CalendarBlank /></IconBtn></nav>

    <div className="daypage" key={d}>
      {list.slice(lead ? 1 : 0).map(b => b === 'share' ? <div ref={pic} key={b}><DayPicture d={d} day={data.days.find(q => q.d === d)} activities={acts} /></div> : <Fragment key={b}>{blocks[b]}</Fragment>)}
    </div>
    {home && <HomeSheet onClose={() => setHome(false)} />}
    {edit && planned && <DaySheet d={d} onClose={() => setEdit(false)} />}
    {cal && <Modal title="Go to a day" onClose={() => setCal(false)} foot={<Btn onClick={() => { to(today); setCal(false) }}>Today</Btn>}><Calendar from={d} min={first} max={today} mark={byDay} years onPick={x => { to(x); setCal(false) }} /><p className="small muted">A dot marks a day with an activity.</p></Modal>}
  </>
}
export const UnderTag = ({ u }: { u: boolean | null }) => u === null ? <span className="tag none">No data</span> : u ? <span className="tag good">Under</span> : <span className="tag over">Went over</span>
