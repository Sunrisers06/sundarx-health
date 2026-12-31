import { useMemo, useState, type ReactNode } from 'react'
import { Barbell, Bed, CheckCircle, Drop, FlagCheckered, Info, Moon, PencilSimple, Trash, WarningCircle } from '@phosphor-icons/react'
import type { RaceDay, WorkId } from '../shared/types.ts'
import { addDays, DAYS, diffDays, short, weekday, weekStart } from '../shared/dates.ts'
import { buildPlan, freeze, kmBetween, kmOn, outlook, spreadFor, statusOf, type Session } from '../shared/plan.ts'
import { CHOICES, coachNotes, extraOn, fuelFor, gearOf, INFO, lighter, nearRace, pieces, sessions, weekFocus, workOn, type Gear, type WeekSum, type Work } from '../shared/coach.ts'
import { dateOf, split } from '../shared/maf.ts'
import * as S from '../shared/stats.ts'
import { scoreOf } from '../shared/score.ts'
import { useApp } from './store.tsx'
import { Btn, Calendar, Card, cx, Modal, Stepper, Switch } from './ui.tsx'
import { clock, int, km, pace } from './format.ts'
import { dayLong, KIND_HUE, KIND_ICON } from './pages/shared.tsx'
import { SurpriseNote } from './planmore.tsx'
import { GymSess, RestBody, useGymDay } from './gymday.tsx'
import './plan.css'

/** Everything the plan screens need from the coach, worked out once per change. */
export function useCoach() {
  const { data, state, plan, runs, today } = useApp(), s = state.settings
  const gear = useMemo(() => gearOf(data.activities, data.days, s, today), [data, s, today])
  const ids = useMemo(() => sessions(plan, s, state.plan), [plan, s, state.plan])
  const vo = useMemo(() => { const l = S.limits(data.activities, data.days, s.age, today), v = S.voTrend(S.voRuns(runs, l), today, today)[0]?.v ?? null; return { v, shape: S.marathonShape(runs, v, today) } }, [data, runs, s.age, today])
  const guess = (d: number) => S.raceTime(d, vo.v, vo.shape), work = (x: Session) => workOn(x, ids, gear, state.plan, guess)
  return { gear, ids, guess, work }
}

/** A session drawn as blocks: width is time, height is heart rate. */
export function Profile({ w, g, big }: { w: Work; g: Gear; big?: boolean }) {
  const lo = g.ceil - 42, hi = g.ceil + (w.steps.some(t => t.hi > g.ceil) ? 22 : 8), y = (b: number) => Math.min(100, Math.max(8, ((b - lo) / (hi - lo)) * 100))
  if (!w.steps.length) return null
  const total = w.steps.reduce((n, t) => n + t.min, 0)
  return <div className={cx('prof', big && 'big')} role="img" aria-label={`${w.name}: ${w.steps.map(t => `${t.name} ${t.min} min`).join(', ')}`}>
    <div className="prof-p">{big && <span className="prof-c" style={{ bottom: `${y(g.ceil)}%` }}><em>{g.ceil} bpm</em></span>}
      {w.steps.map((t, i) => <div key={i} style={{ flex: t.min }} data-tip={big ? `${t.name}\n${t.min} min, ${Math.round(t.lo)}–${Math.round(t.hi)} bpm` : undefined}>{pieces(t).map((p, j) => <i key={j} className={p.bpm > g.ceil ? 'hard' : p.part === 'main' ? 'main' : 'soft'} style={{ flex: p.min, height: `${y(p.bpm)}%` }} />)}</div>)}</div>
    {big && <div className="prof-x"><span>0</span><span>{Math.round(total / 2)}</span><span>{total} min</span></div>}
  </div>
}
const bpm = (a: number, b: number) => `${Math.round(a)}–${Math.round(b)}`

/** The whole session of one day: steps, reasons, fuel, strength, and how it went. */
export function SessionCard({ d, onEdit, onOff }: { d: string; onEdit: () => void; onOff: () => void }) {
  const { state, plan, runs, today, ceil, update } = useApp(), s = state.settings, { gear, work } = useCoach(), x = plan.byDate.get(d), gym = useGymDay()(d)
  if (!x || d < s.started) return null
  if (gym && !x.km && kmOn(runs, d) < 0.5) return <GymSess d={d} onEdit={onEdit} />
  const w = work(x), I = KIND_ICON[x.kind], race = x.kind === 'race' ? nearRace(state.plan, d) : undefined, st = statusOf(x, runs, today), can = d >= today && !x.paused, choices = can && kmOn(runs, d) < 0.5 ? CHOICES[x.kind] : undefined
  const wk = plan.weeks.find(v => v.start === weekStart(d)), extra = wk ? extraOn(wk, d, s) : null, fuel = fuelFor(w.min, !!race)
  const pick = (id: WorkId) => update(`${INFO[id].name} on ${dayLong(d)}`, q => { q.plan.works = { ...q.plan.works, [d]: id } })
  if (s.gym && x.kind === 'off' && !x.paused && kmOn(runs, d) < 0.5) return <RestBody d={d} onEdit={onEdit} />
  return <Card className="sess">
    <header className="sess-h"><span className={cx('blob lg', KIND_HUE[x.kind])}><I size={26} /></span><div><h2>{x.paused ? 'Plan paused' : race?.name ?? w.name}</h2><p>{d === today ? 'Today' : dayLong(d)}</p></div>
      {x.km > 0 && !x.paused && <dl><div><dt>Distance</dt><dd>{km(x.km)}<small>km</small></dd></div><div><dt>Time</dt><dd>{w.min < 100 ? w.min : clock(w.min * 60).slice(0, -3)}<small>{w.min < 100 ? 'min' : 'h'}</small></dd></div><div data-tip={'Training load\nMinutes times effort (TRIMP), the same number as in Statistics'} tabIndex={0}><dt>Load</dt><dd>{w.load}</dd></div></dl>}
      {can && x.kind !== 'race' && <div className="row sess-go">{x.kind !== 'off' && <Btn onClick={onOff}><Bed />Day off</Btn>}<Btn onClick={onEdit}><PencilSimple />Change</Btn></div>}</header>
    {st === 'done' || st === 'partial' || st === 'extra' ? <Result d={d} id={w.id} ceil={ceil} /> : null}
    <SurpriseNote d={d} />
    {x.paused ? <p className="muted">No running on this day. Get well, or enjoy the trip.</p> : <div className={cx('sess-b', !w.steps.length && 'rest')}>
      {w.steps.length > 0 && <div><Profile w={w} g={gear} big />
        <ol className="steps">{w.steps.map((t, i) => <li key={i}><u className={cx('k', t.hi > ceil ? 'coral' : t.part === 'main' ? 'green' : 'aqua')} /><div><b>{t.name}</b>{t.note && <small>{t.note}</small>}</div><span>{t.min} min<small>{km(t.km)} km</small></span><span>{bpm(t.lo, t.hi)}<small>bpm</small></span><span data-tip={gear.guess ? 'A gentle guess\nRun a few times inside your band, then this uses your own pace' : 'Expected pace\nFrom your own MAF pace of the last 60 days. Heart rate always wins over pace'} tabIndex={0}>{pace(t.pace)}<small>/km</small></span></li>)}</ol></div>}
      <div className="sess-r">
        <p className="why">{w.why}</p>
        <ul className="ticks">{w.how.map(t => <li key={t}>{t}</li>)}</ul>
        {fuel && <p className="aid"><Drop size={18} /><span>{fuel}</span></p>}
        {extra && <div className="aid"><Barbell size={18} /><span><b>{extra.name}, {extra.min} min{x.km > 0 ? ' after the run' : ''}</b>{extra.moves.map(m => <small key={m}>{m}</small>)}</span></div>}
        {gym && <a className="aid" href="#/gym"><Barbell size={18} /><span><b>{gym.name}, {gym.min} min{x.km > 0 ? ' after the run' : ''}</b><small>Open Gym to see the exercises</small></span></a>}
      </div></div>}
    {choices && <div className="swap"><b>Run it another way</b><div className="chips">{choices.map(id => <button type="button" key={id} aria-pressed={id === w.id} onClick={() => pick(id)}>{INFO[id].name}</button>)}</div></div>}
  </Card>
}

/** What you ran against what the day asked for. */
function Result({ d, id, ceil }: { d: string; id: WorkId; ceil: number }) {
  const { runs, state, plan } = useApp(), { gear, ids } = useCoach(), xs = runs.filter(r => dateOf(r) === d), sc = xs.map(r => scoreOf(r, { s: state.settings, plan, edits: state.plan, ids, gear, runs })).filter(v => v != null).sort((a, b) => b.total - a.total)[0], sec = xs.reduce((n, r) => n + r.sec, 0), dist = xs.reduce((n, r) => n + r.km, 0)
  const t = xs.map(r => split(r, ceil)).filter(v => v != null).reduce((n, v) => ({ below: n.below + v.below, band: n.band + v.band, above: n.above + v.above, total: n.total + v.total }), { below: 0, band: 0, above: 0, total: 0 })
  const part = (v: number) => Math.round((v / t.total) * 100), easy = !['reps', 'blocks', 'steady', 'race'].includes(id), over = t.total ? t.above / t.total : 0
  const word = id === 'off' ? 'You ran on a day off' : !t.total || !easy ? 'Session done' : over <= 0.1 ? 'Done, and easy as planned' : `Done, but too hard for this day`
  return <div className={cx('result', easy && over > 0.1 && id !== 'off' && 'warm')}><h3>{word}</h3><ul>{sc && <li><b>{sc.total}</b>run score</li>}<li><b>{km(dist)} km</b>{clock(sec)}</li>{dist > 0 && <li><b>{pace(sec / dist)}</b>/km</li>}{t.total > 0 && <><li><b>{part(t.band)}%</b>in your band</li><li><b>{part(t.above)}%</b>over {ceil} bpm</li></>}</ul></div>
}

/** The week in a coach's words, with its place in the four-week cycle. */
export function WeekBrief({ sum, all, onWeek }: { sum: WeekSum; all: WeekSum[]; onWeek: (w: string) => void }) {
  const of = useGymDay(), gyms = sum.week.sessions.map(x => of(x.d)).filter(v => v != null)
  const { state, runs, data, today } = useApp(), s = state.settings, f = weekFocus(sum), w = sum.week, end = addDays(w.start, 6), did = kmBetween(runs, w.start, end)
  const from = sum.i === 0 ? 0 : sum.i - sum.turn + 1, block = all.slice(from, sum.i === 0 ? 1 : from + 4), top = Math.max(1, ...block.map(b => b.km)), strength = w.sessions.filter(x => extraOn(w, x.d, s)?.name.startsWith('Strength')).length
  const nights = data.days.filter(d => d.d >= w.start && d.d <= end && d.sleep), slept = nights.reduce((n, d) => n + d.sleep!, 0) / nights.length
  const row = (a: string, b: ReactNode, c?: ReactNode, tip?: string) => <div data-tip={tip} tabIndex={tip ? 0 : undefined}><dt>{a}</dt><dd>{b}{c && <small>{c}</small>}</dd></div>
  return <Card title={f.title} className="brief" side={<span className="tag">{['Base', 'Build', 'Sharpen', 'Peak'][sum.phase]}</span>}>
    <p className="lead">{f.text}</p>
    {block.length > 1 && <div className="cyc" role="group" aria-label="This four-week cycle">{block.map(b => <button type="button" key={b.week.start} aria-pressed={b.i === sum.i} onClick={() => onWeek(b.week.start)} aria-label={`Week of ${short(b.week.start)}, ${km(b.km)} km`}><b>{km(b.km)}</b><i className={cx(b.week.light && 'light')} style={{ height: `${(b.km / top) * 58}px` }} /><span>{short(b.week.start)}</span></button>)}</div>}
    <dl className="facts2">
      {row('Distance', `${km(sum.km)} km`, did > 0.5 ? `${km(did)} km done` : sum.change != null ? `${sum.change >= 0 ? '+' : '−'}${Math.abs(Math.round(sum.change * 100))}% on the week before` : undefined)}
      {row('Running time', `${clock(sum.min * 60).slice(0, -3)} h`)}
      {row('Longest run', `${km(sum.long)} km`, sum.km ? `${Math.round((sum.long / sum.km) * 100)}% of the week` : undefined)}
      {row('Easy running', `${Math.round(sum.easy * 100)}%`, 'of the time', 'Easy running\nShare of the planned time at or under your ceiling')}
      {row('Training load', int(sum.load), undefined, 'Training load\nMinutes times effort (TRIMP), the same number as in Statistics')}
      {gyms.length > 0 && row('Gym', `${gyms.length} ${gyms.length === 1 ? 'workout' : 'workouts'}`, gyms.map(v => `${v.name} ${DAYS[weekday(v.d)]}`).join(', '))}
      {s.extras !== false && strength > 0 && row('Strength', `${strength} × 15 min`, 'at home')}
    </dl>
    <p className="aid"><Moon size={18} /><span>{nights.length > 2 && w.start <= today ? `You slept ${Math.floor(slept / 3600)} h ${String(Math.round((slept % 3600) / 60)).padStart(2, '0')} min a night. ` : ''}Aim for seven hours or more{s.sleepGoal < 7 ? `. Your goal is set to ${s.sleepGoal} hours` : ''}.</span></p>
  </Card>
}

const TONE = { good: CheckCircle, info: Info, watch: WarningCircle }
export function CoachNotes({ onRace }: { onRace: () => void }) {
  const { data, state, plan, today, update } = useApp(), notes = useMemo(() => coachNotes({ acts: data.activities, days: data.days, s: state.settings, edits: state.plan, plan, today, feels: state.feels }), [data, state, plan, today]), less = lighter(plan, today)
  return <Card title="Coach notes" className="coach">{notes.length ? <ul>{notes.map(n => { const I = TONE[n.tone]; return <li key={n.id} className={n.tone}><I size={22} weight="fill" /><div><b>{n.title}</b><p>{n.text}</p>
    {n.act === 'rest' && <div className="row"><Btn onClick={() => update('Today is a day off', q => { q.plan.overrides[today] = { kind: 'off', km: 0 } })}>Take today off</Btn></div>}
    {n.act === 'lighter' && less.length > 0 && <div className="row"><Btn onClick={() => update('The rest of this week is a quarter shorter', q => { for (const x of less) q.plan.overrides[x.d] = { kind: x.kind, km: x.km } })}>Shorten the rest of this week</Btn></div>}
    {n.act === 'race' && <div className="row"><Btn onClick={onRace}>Open race</Btn></div>}</div></li> })}</ul> : <p className="muted">Notes appear after a few runs with heart rate.</p>}</Card>
}

const DIST: [string, number][] = [['5 km', 5], ['10 km', 10], ['Half marathon', 21.1], ['Marathon', 42.2]]
const seconds = (t: string) => { const p = t.trim().split(':').map(Number); return /^\d{1,2}(:[0-5]\d){1,2}$/.test(t.trim()) ? (p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]) : null }

/** Add or change a race. The plan makes the weeks around it lighter by itself. */
export function RaceSheet({ race, onClose }: { race?: RaceDay; onClose: () => void }) {
  const { state, plan, runs, today, update } = useApp(), s = state.settings, { guess } = useCoach(), y0 = `${s.year}-01-01`, y1 = `${s.year}-12-31`, min = today < y0 ? y0 : today
  const start = addDays(weekStart(addDays(min, 56)), 6)
  const [name, setName] = useState(race?.name ?? ''), [d, setD] = useState(race?.d ?? (start > y1 ? y1 : start)), [dist, setDist] = useState(race?.km ?? 10), [goal, setGoal] = useState(race?.goal ? clock(race.goal) : ''), [make, setMake] = useState(true)
  const sec = seconds(goal), bad = !!goal.trim() && !sec, taken = (state.plan.races ?? []).some(r => r.d === d && r.d !== race?.d), est = guess(dist)
  const without = useMemo(() => { const p = structuredClone(state.plan); freeze(plan, p, s, today); if (race) { p.races = (p.races ?? []).filter(r => r.d !== race.d); p.spreads = p.spreads.filter(v => v.race !== race.d) } return p }, [race]) // eslint-disable-line
  const next = useMemo(() => {
    const p = structuredClone(without); p.races = [...(p.races ?? []), { d, name: name.trim() || 'My race', km: dist, ...(sec ? { goal: sec } : {}), added: race?.added ?? today }]
    delete p.overrides[d]; if (p.frozen) delete p.frozen[d]
    const lost = buildPlan(s, without, runs, today).total - buildPlan(s, p, runs, today).total, after = addDays(d, 15)
    if (make && !p.climb && lost >= 1 && after <= y1) p.spreads.push({ ...spreadFor(lost, s, after), race: d })
    return p
  }, [d, dist, sec, name, make]) // eslint-disable-line
  const after = useMemo(() => buildPlan(s, next, runs, today), [next]) // eslint-disable-line
  const long = [...after.byDate.values()].filter(v => v.d >= today && v.d < d).reduce((n, v) => Math.max(n, v.km), 0), fore = (p: typeof plan, e: typeof next) => outlook(p, s, e, runs, today).forecast
  return <Modal title={race ? 'Change race' : 'Add a race'} onClose={onClose} foot={<>
    {race && <Btn onClick={() => { update('Race removed', q => { q.plan = without }); onClose() }}><Trash />Remove race</Btn>}
    <Btn kind="main" disabled={bad || taken || d < min} onClick={() => { update(`${name.trim() || 'My race'} is in your plan`, q => { q.plan = next }); onClose() }}>Save race</Btn></>}>
    <label className="field col"><b>Name</b><input className="input" maxLength={40} placeholder="City run" value={name} onChange={e => setName(e.target.value)} /></label>
    <div className="field col"><b>Distance</b><div className="chips">{DIST.map(([n, v]) => <button type="button" key={n} aria-pressed={v === dist} onClick={() => setDist(v)}>{n}</button>)}</div><Stepper label="race distance" value={dist} onChange={setDist} step={0.5} min={1} max={100} unit="km" /></div>
    <Calendar from={d} min={min} max={y1} onPick={setD} /><p className="range">{dayLong(d)}, {Math.max(0, Math.floor(diffDays(today, d) / 7))} weeks from now</p>
    <label className="field col"><b>Goal time, if you have one</b><input className="input" inputMode="numeric" placeholder={est ? clock(est) : '1:00:00'} value={goal} onChange={e => setGoal(e.target.value)} aria-invalid={bad} /><small>{bad ? 'Write it like 58:30 or 2:05:00' : sec ? `${pace(sec / dist)} per km${est ? `. Today you could run about ${clock(est)}` : ''}` : est ? `Today you could run about ${clock(est)}. An estimate from your recent runs` : 'Needs a few recent runs for an estimate'}</small></label>
    {!state.plan.climb && <div className="field"><div><b>Make up the lost distance later</b><small>Spread thinly, from two weeks after the race</small></div><Switch label="Make up the lost distance later" on={make} onChange={setMake} /></div>}
    {taken && <p className="warnline"><WarningCircle />There is already a race on this day.</p>}
    {long < dist * 0.7 && <p className="warnline"><WarningCircle />Your longest planned run before it is only {km(long)} km. Get to about {km(Math.round(dist * 0.75))} km first: pick a later date or a shorter race, or raise your year target.</p>}
    <dl className="change"><div><dt>Longest run before the race</dt><dd><b>{km(long)} km</b></dd></div><div><dt>Race week</dt><dd><b>{km((after.weeks.find(v => v.start === weekStart(d))?.km ?? 0) - dist)} km + race</b></dd></div><div><dt>Year forecast</dt><dd>{int(fore(plan, state.plan))} km<b>{int(fore(after, next))} km</b></dd></div></dl>
  </Modal>
}
export function RaceCard({ onOpen }: { onOpen: (r?: RaceDay) => void }) {
  const { state, today } = useApp(), { guess } = useCoach(), rs = [...(state.plan.races ?? [])].sort((a, b) => a.d.localeCompare(b.d))
  return <Card title="Races" side={rs.length > 0 && <Btn onClick={() => onOpen()}>Add race</Btn>}>{rs.length ? <ul className="rows">{rs.map(r => { const est = guess(r.km), n = diffDays(today, r.d); return <li key={r.d}><button type="button" onClick={() => onOpen(r)}><span><b>{r.name}</b><small>{dayLong(r.d)}, {km(r.km)} km{r.goal ? `, goal ${clock(r.goal)}` : ''}</small></span><span className="right"><b>{n < 0 ? 'Done' : n < 14 ? `${n} ${n === 1 ? 'day' : 'days'}` : `${Math.floor(n / 7)} weeks`}</b>{est && n >= 0 && <small>about {clock(est)} today</small>}</span></button></li> })}</ul>
    : <div className="empty small"><FlagCheckered size={34} /><p>Have a race in mind? The plan makes the week before it lighter and lets you recover after.</p><Btn kind="main" onClick={() => onOpen()}>Add race</Btn></div>}</Card>
}
