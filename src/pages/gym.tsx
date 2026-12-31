import { useMemo, useState } from 'react'
import { ArrowRight, Barbell, CheckCircle, Play, Plus } from '@phosphor-icons/react'
import type { GymPart, GymSession, GymSet } from '../../shared/types.ts'
import { addDays, short, weekStart } from '../../shared/dates.ts'
import { doneBefore, mixOf, MOVES, movesAt, MUSCLE_IDS, MUSCLES, nextGym, PART_NAME, RUN_MUSCLES, setsPer, SOURCE, stageOf, STAGES, type PlanNo } from '../../shared/gym.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, Tabs } from '../ui.tsx'
import { int, km, uid } from '../format.ts'
import { PageHead } from '../head.tsx'
import { go } from '../shell.tsx'
import { allMuscles, BodyMap } from '../body.tsx'
import { GymRules, Log, useDraft, useGymDay, volume, WeekBodies, WorkView } from '../gymday.tsx'
import { Guide } from '../workout.tsx'
import { dayLong } from './shared.tsx'

/** One of the two workouts, as it will be the next time. */
function Workout({ onLog }: { onLog: (g: GymSession) => void }) {
  const { state, plan, today } = useApp(), soon = nextGym(plan, state, today, today), [part, setPart] = useState<GymPart>(soon?.part ?? 'lower'), [no, setNo] = useState<PlanNo>(soon?.no ?? 1), g = nextGym(plan, state, today, today, part, no), draft = useDraft(), [on, setOn] = useState(false)
  return <Card title={`${PART_NAME[part]} ${no}`} className="gwide" side={<><Tabs label="Plan" value={String(no) as '1' | '2'} onChange={v => setNo(Number(v) as PlanNo)} options={[['1', 'Plan 1'], ['2', 'Plan 2']]} /><Tabs label="Workout" value={part} onChange={setPart} options={[['upper', 'Upper'], ['lower', 'Lower']]} /></>}>
    {g ? <><div className="gnext"><p><b>{g.d === today ? 'Today' : dayLong(g.d)}</b>, about {g.min} minutes. Step {g.stage + 1} of {STAGES.length}: {STAGES[g.stage].name.toLowerCase()}</p><div className="row"><Btn onClick={() => onLog(structuredClone(draft(g)))}>{g.d === today ? 'Log it' : 'I did it today'}</Btn><Btn kind="main" onClick={() => setOn(true)}><Play weight="fill" />{g.d === today ? 'Start workout' : 'Start it now'}</Btn></div></div>
      {on && <Guide g={g} onClose={() => setOn(false)} />}
      <p className="small muted">Plan 1 one week, plan 2 the next. Exercises, sets and repetitions from <a className="link" href={SOURCE} target="_blank" rel="noreferrer">PureGym’s upper lower split</a>, with fewer sets at the start.</p>
      <WorkView key={part + no} g={g}><GymRules g={g} /></WorkView></> : <p className="muted">No {PART_NAME[part].toLowerCase()} workout in the next six weeks.</p>}</Card>
}
/** From slow to hard, and how much every muscle gets at each step. */
function Steps() {
  const { state, today } = useApp(), tomorrow = addDays(today, 1), n = Math.min(doneBefore(state.gym, 'lower', tomorrow), doneBefore(state.gym, 'upper', tomorrow)), at = stageOf(n), [sel, setSel] = useState(at), x = STAGES[sel]
  const per = setsPer(([1, 2] as const).flatMap(no => (['lower', 'upper'] as const).map(p => ({ moves: movesAt(p, no), sets: x.sets, small: x.small })))), top = Math.max(...Object.values(per)), ms = [...MUSCLE_IDS].sort((a, b) => per[b] - per[a])
  return <Card title="From slow to hard" className="gwide"><div className="ghard"><ol className="gsteps">{STAGES.map((y, i) => <li key={y.name}><button type="button" aria-pressed={i === sel} className={cx(i === at && 'now', i < at && 'done')} onClick={() => setSel(i)}><span className="num">{i < at ? <CheckCircle size={20} /> : i + 1}</span><span><b>{y.name}{i === at && <i className="tag">you are here</i>}</b><small>{i ? `After ${y.from} of each workout` : 'The first two of each workout'}</small>{i === sel && <span>{y.text}</span>}</span></button></li>)}</ol>
      <div><h3>Sets a week for every muscle</h3><ul className="cover">{ms.map(m => <li key={m} data-tip={`${MUSCLES[m][0]}\n${MUSCLES[m][1]}`} tabIndex={0}><span>{MUSCLES[m][0]}</span><div><i style={{ width: `${(per[m] / top) * 100}%` }} /></div><b>{km(per[m] / 2)}</b>{RUN_MUSCLES.includes(m) ? <em>+ runs</em> : <em />}</li>)}</ul><p className="small muted">Average of both plans. A muscle an exercise is made for counts one, a helping muscle a half. When every set reaches the top number, the app adds 2.5 kg and starts again from the low one.</p></div></div></Card>
}

export function Gym(_: { arg: string }) {
  const { state, data, today, runs } = useApp(), s = state.settings, [draft, setDraft] = useState<GymSession | null>(null), of = useGymDay(), m = mixOf(s)
  const watch = data.activities.filter(a => a.sport === 'gym').slice(0, 6), logs = [...state.gym].sort((a, b) => b.d.localeCompare(a.d))
  const weeks = useMemo(() => Array.from({ length: 8 }, (_, i) => addDays(weekStart(today), -7 * (7 - i))).map(w => ({ w, v: state.gym.filter(g => g.d >= w && g.d <= addDays(w, 6)).reduce((n, g) => n + volume(g), 0) })), [state.gym, today]), top = Math.max(1, ...weeks.map(w => w.v))
  const best = useMemo(() => { const m = new Map<string, GymSet & { d: string }>(); for (const g of state.gym) for (const x of g.sets) { const b = m.get(x.ex); if (x.kg > 0 && (!b || x.kg > b.kg || (x.kg === b.kg && x.reps > b.reps))) m.set(x.ex, { ...x, d: g.d }) } return [...m.values()].sort((a, b) => b.kg - a.kg) }, [state.gym])
  if (!s.gym) return <><PageHead title="Gym" /><Card className="gymoff"><div className="offbody"><BodyMap glow={allMuscles('main')} label="Every muscle group" /></div><h2>Your whole body, in two workouts a week</h2><p>For a runner who is new to lifting. The plan puts four runs, two workouts and one full rest day into your week, and starts slowly.</p><Btn kind="main" onClick={() => go('plan', 'set')}>Set up my plan<ArrowRight weight="bold" size={15} /></Btn>
    {watch.length > 0 && <div className="watchlist"><h3>Already on your watch</h3><ul>{watch.map(a => <li key={a.id}><b>{a.name}</b><span>{short(a.start.slice(0, 10))} {a.start.slice(0, 4)}, {int(a.sec / 60)} min</span></li>)}</ul></div>}</Card></>
  const now = of(today)
  return <><PageHead title="Gym"><Btn onClick={() => go('plan', 'set')}><Barbell />Change the days</Btn><Btn onClick={() => setDraft({ id: uid(), d: today, name: 'My workout', sets: [{ ex: MOVES.lower[0].ex, reps: 8, kg: 0 }] })}><Plus weight="bold" />Other workout</Btn></PageHead><div className="gym">
    {!m && <div className="banner gwide"><p>Your week still has {7 - s.offDays.length} runs. Make room for the gym in one plan.</p><Btn onClick={() => go('plan', 'set')}>Open plan</Btn></div>}
    {now?.watch && !now.done && <p className="banner gwide">Your watch recorded a workout today. Log your weights, so the next one can build on them.</p>}
    <Workout key={runs.length ? 'on' : 'off'} onLog={setDraft} />
    <WeekBodies />
    <Steps />
    <Card title="Workouts" count={logs.length}>{logs.length ? <ul className="rows">{logs.map(g => <li key={g.id}><button type="button" onClick={() => setDraft(structuredClone(g))}><span><b>{g.name}</b><small>{short(g.d)}, {g.sets.length} sets</small></span><b>{int(volume(g))} kg</b></button></li>)}</ul> : <div className="empty small"><p>Your logged workouts appear here.</p></div>}</Card>
    <Card title="Best lifts">{best.length ? <ul className="rows">{best.map(b => <li key={b.ex}><div><span><b>{b.ex}</b><small>{short(b.d)}</small></span><b>{km(b.kg)} kg × {b.reps}</b></div></li>)}</ul> : <div className="empty small"><p>Log a set with weight to see your best.</p></div>}</Card>
    {logs.length > 0 && <Card title="Weight moved per week" className="gwide"><div className="gbars">{weeks.map((w, i) => <div key={w.w} data-tip={`${int(w.v)} kg\nWeek of ${short(w.w)}`} tabIndex={0}><i className={cx(i === 7 && 'now')} style={{ height: `${Math.max(w.v ? 4 : 1, (w.v / top) * 100)}%` }} /><span>{short(w.w)}</span></div>)}</div></Card>}</div>
    {draft && <Log g={draft} set={setDraft} old={state.gym.some(g => g.id === draft.id)} />}</>
}
