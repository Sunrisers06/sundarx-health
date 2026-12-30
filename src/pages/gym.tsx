import { useMemo, useState } from 'react'
import { Barbell, Plus, Trash, X } from '@phosphor-icons/react'
import type { GymSession, GymSet } from '../../shared/types.ts'
import { addDays, DAYS, DAYS_LONG, short, weekStart } from '../../shared/dates.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, IconBtn, Modal, Stepper } from '../ui.tsx'
import { int, km, uid } from '../format.ts'
import { PageHead } from '../head.tsx'

const LIB = ['Squat', 'Romanian deadlift', 'Split squat', 'Hip thrust', 'Calf raise', 'Step-up', 'Bench press', 'Row', 'Overhead press', 'Pull-up', 'Side plank', 'Dead bug']
const START: Record<string, GymSet[]> = {
  'Runner strength A': ['Squat', 'Romanian deadlift', 'Calf raise', 'Row'].flatMap(ex => [0, 1, 2].map(() => ({ ex, reps: 8, kg: 0 }))),
  'Runner strength B': ['Split squat', 'Hip thrust', 'Overhead press', 'Side plank'].flatMap(ex => [0, 1, 2].map(() => ({ ex, reps: 10, kg: 0 }))),
}
const volume = (g: GymSession) => g.sets.reduce((n, x) => n + x.reps * x.kg, 0)
export function Gym(_: { arg: string }) {
  const { state, data, today, update, plan } = useApp(), s = state.settings, [draft, setDraft] = useState<GymSession | null>(null)
  const clash = (d: number) => d === s.longDay || d === (s.longDay + 6) % 7
  const watch = data.activities.filter(a => a.sport === 'gym').slice(0, 6), logs = [...state.gym].sort((a, b) => b.d.localeCompare(a.d))
  const weeks = useMemo(() => Array.from({ length: 8 }, (_, i) => addDays(weekStart(today), -7 * (7 - i))).map(w => ({ w, v: state.gym.filter(g => g.d >= w && g.d <= addDays(w, 6)).reduce((n, g) => n + volume(g), 0) })), [state.gym, today]), top = Math.max(1, ...weeks.map(w => w.v))
  const best = useMemo(() => { const m = new Map<string, GymSet & { d: string }>(); for (const g of state.gym) for (const x of g.sets) { const b = m.get(x.ex); if (x.kg > 0 && (!b || x.kg > b.kg || (x.kg === b.kg && x.reps > b.reps))) m.set(x.ex, { ...x, d: g.d }) } return [...m.values()].sort((a, b) => b.kg - a.kg) }, [state.gym])
  /** A template starts from what you lifted last time. */
  const begin = (name: string, sets: GymSet[]) => { const last = logs.find(g => g.name === name); setDraft({ id: uid(), d: today, name, sets: structuredClone(last?.sets ?? sets) }) }
  if (!s.gym) return <><PageHead title="Gym" /><Card className="gymoff"><span className="blob yellow xl"><Barbell size={44} /></span><h2>Ready when you are</h2><p>Gym days join your running week, away from the long run. You can log sets here, and one weekly task becomes a gym task.</p><Btn kind="main" onClick={() => update('Gym is on', a => { a.settings.gym = true; a.settings.gymDays = [2, 4] })}>Turn on gym</Btn>
    {watch.length > 0 && <div className="watchlist"><h3>Already on your watch</h3><ul>{watch.map(a => <li key={a.id}><b>{a.name}</b><span>{short(a.start.slice(0, 10))} {a.start.slice(0, 4)}, {int(a.sec / 60)} min</span></li>)}</ul></div>}</Card></>
  return <><PageHead title="Gym"><Btn kind="main" onClick={() => begin('My session', [{ ex: 'Squat', reps: 8, kg: 0 }])}><Plus weight="bold" />Log session</Btn></PageHead><div className="gym">
    <Card title="Gym days" side={<button type="button" className="link" onClick={() => update('Gym is off', a => { a.settings.gym = false })}>Turn off</button>}><div className="chips days">{[1, 2, 3, 4, 5, 6, 0].map(d => { const on = s.gymDays.includes(d), no = clash(d); return <button type="button" key={d} disabled={no && !on} aria-pressed={on} data-tip={no ? 'Too close to your long run' : DAYS_LONG[d]} onClick={() => update('Gym days changed', a => { a.settings.gymDays = on ? a.settings.gymDays.filter(x => x !== d) : [...a.settings.gymDays, d] })}>{DAYS[d]}</button> })}</div>
      {s.gymDays.some(clash) && <p className="warnline">A gym day sits on or right before your long run. Move it to protect your legs.</p>}
      <h3>Start from</h3><div className="templates">{Object.entries(START).map(([n, x]) => <button type="button" key={n} onClick={() => begin(n, x)}><Barbell /><b>{n}</b><small>{[...new Set(x.map(v => v.ex))].join(', ')}</small></button>)}</div><p className="small muted">{plan.byDate.get(today)?.kind === 'long' || plan.byDate.get(today)?.kind === 'test' ? 'Today is an important run. Keep the gym for another day.' : 'Best after an easy run, or on its own.'}</p></Card>
    <Card title="Weight moved per week"><div className="gbars">{weeks.map((w, i) => <div key={w.w} data-tip={`${int(w.v)} kg\nWeek of ${short(w.w)}`} tabIndex={0}><i className={cx(i === 7 && 'now')} style={{ height: `${Math.max(w.v ? 4 : 1, (w.v / top) * 100)}%` }} /><span>{short(w.w)}</span></div>)}</div></Card>
    <Card title="Sessions" count={logs.length}>{logs.length ? <ul className="rows">{logs.map(g => <li key={g.id}><button type="button" onClick={() => setDraft(structuredClone(g))}><span><b>{g.name}</b><small>{short(g.d)}, {g.sets.length} sets</small></span><b>{int(volume(g))} kg</b></button></li>)}</ul> : <div className="empty small"><p>Your logged sessions appear here.</p></div>}</Card>
    <Card title="Best lifts">{best.length ? <ul className="rows">{best.map(b => <li key={b.ex}><div><span><b>{b.ex}</b><small>{short(b.d)}</small></span><b>{km(b.kg)} kg × {b.reps}</b></div></li>)}</ul> : <div className="empty small"><p>Log a set with weight to see your best.</p></div>}</Card></div>
    {draft && <Log g={draft} set={setDraft} old={state.gym.some(g => g.id === draft.id)} />}</>
}
function Log({ g, set, old }: { g: GymSession; set: (g: GymSession | null) => void; old: boolean }) {
  const { update, today } = useApp(), [ex, setEx] = useState(''), names = [...new Set(g.sets.map(x => x.ex))]
  const change = (i: number, v: Partial<GymSet>) => set({ ...g, sets: g.sets.map((x, j) => (j === i ? { ...x, ...v } : x)) }), add = (e: string) => { const l = g.sets.findLast(x => x.ex === e); set({ ...g, sets: [...g.sets, { ex: e, reps: l?.reps ?? 8, kg: l?.kg ?? 0 }] }) }
  return <Modal title={old ? 'Edit session' : 'Log session'} onClose={() => set(null)} foot={<>{old && <Btn onClick={() => { update('Session removed', a => { a.gym = a.gym.filter(x => x.id !== g.id) }); set(null) }}><Trash />Remove</Btn>}<Btn kind="main" disabled={!g.sets.length || !g.name.trim()} onClick={() => { update(old ? 'Session changed' : 'Session logged', a => { a.gym = [...a.gym.filter(x => x.id !== g.id), g] }); set(null) }}>Save session</Btn></>}>
    <label className="field col"><b>Name</b><input className="input" maxLength={60} value={g.name} onChange={e => set({ ...g, name: e.target.value })} /></label>
    <div className="field col"><b>Day</b><div className="chips days">{Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map(d => <button type="button" key={d} aria-pressed={d === g.d} onClick={() => set({ ...g, d })}>{d === today ? 'Today' : short(d)}</button>)}</div></div>
    {names.map(n => <section key={n} className="exercise"><header><h3>{n}</h3><button type="button" className="mini" onClick={() => add(n)}><Plus size={14} weight="bold" />Set</button></header>{g.sets.map((x, i) => x.ex === n && <div key={i} className="setrow"><Stepper label={`${n} reps`} value={x.reps} onChange={v => change(i, { reps: v })} min={1} max={200} unit="reps" /><Stepper label={`${n} weight`} value={x.kg} onChange={v => change(i, { kg: v })} step={2.5} max={500} unit="kg" /><IconBtn label="Remove set" onClick={() => set({ ...g, sets: g.sets.filter((_, j) => j !== i) })}><X weight="bold" /></IconBtn></div>)}</section>)}
    <div className="field col"><b>Add exercise</b><div className="chips">{LIB.filter(e => !names.includes(e)).map(e => <button type="button" key={e} onClick={() => add(e)}>{e}</button>)}</div><form className="row" onSubmit={e => { e.preventDefault(); if (ex.trim()) { add(ex.trim()); setEx('') } }}><input className="input" placeholder="Another exercise" aria-label="Another exercise" maxLength={40} value={ex} onChange={e => setEx(e.target.value)} /><Btn type="submit" disabled={!ex.trim()}>Add</Btn></form></div>
  </Modal>
}
