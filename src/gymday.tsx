import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Barbell, Bed, Info, Pause, PencilSimple, Play, Plus, SkipForward, Trash, X } from '@phosphor-icons/react'
import type { GymSession, GymSet } from '../shared/types.ts'
import { addDays, DAYS, range, short, weekday, weekStart } from '../shared/dates.ts'
import { dateOf } from '../shared/maf.ts'
import { kmOn } from '../shared/plan.ts'
import { COOL, EASE, exLow, gymDay, HEAVY, MORE, moveOf, MOVES, MUSCLES, nextSets, PART_NAME, prepMin, RUN_MUSCLES, setsOf, STAGES, WARM, type GymDay, type Move, type Muscle, type Prep } from '../shared/gym.ts'
import { useApp } from './store.tsx'
import { BodyMap, Figure, glowOf, type Glow } from './body.tsx'
import { MoveArt } from './moveart.tsx'
import { EaseGuide, Guide } from './workout.tsx'
import { Btn, Card, cx, IconBtn, Modal, Stepper } from './ui.tsx'
import { int, km, uid } from './format.ts'
import { dayLong } from './pages/shared.tsx'
import { go } from './shell.tsx'
import './gym.css'

export const volume = (g: GymSession) => g.sets.reduce((n, x) => n + x.reps * x.kg, 0)
export type DayGym = GymDay & { watch: boolean; went: boolean }
/** The workout of a day, and whether it happened: written down here, or recorded by the watch. */
export function useGymDay() {
  const { state, plan, data, today } = useApp()
  return useMemo(() => {
    const watch = new Set(data.activities.filter(a => a.sport === 'gym').map(dateOf))
    return (d: string): DayGym | null => { const g = gymDay(plan, state, d, today); return g && { ...g, watch: watch.has(d), went: g.done || watch.has(d) } }
  }, [plan, state, data.activities, today])
}
const FACE: Record<Muscle, 'front' | 'back'> = { chest: 'front', shoulders: 'front', biceps: 'front', triceps: 'back', forearms: 'front', abs: 'front', obliques: 'front', upperback: 'back', lats: 'back', lowerback: 'back', hips: 'back', glutes: 'back', quads: 'front', hams: 'back', inner: 'front', calves: 'back', shins: 'front' }
export const names = (ms: Muscle[]) => ms.map(m => MUSCLES[m][0].toLowerCase().replace('achilles', 'Achilles')).join(', ')
/** Muscles of a whole workout: the ones it is made for, and the ones that only help. */
export const musclesOf = (moves: Move[]) => { const main = [...new Set(moves.flatMap(m => m.main))]; return { main, help: [...new Set(moves.flatMap(m => m.help))].filter(m => !main.includes(m)) } }
const amount = (m: Move, x: GymSet) => `${x.reps}${m.open ? ' or more' : ''}${m.sec ? ' s' : ''}${m.each ? ' each side' : ''}`

/** The figures move until you stop them. The browser remembers it. */
function useMoving(): [boolean, ReactNode] {
  const [on, set] = useState(() => { try { return localStorage.getItem('sx-move') !== 'off' } catch { return true } })
  const flip = () => { set(!on); try { localStorage.setItem('sx-move', on ? 'off' : 'on') } catch { /* private window */ } }
  return [on, <button type="button" className="mini gmove" onClick={flip}>{on ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}{on ? 'Stop the figures' : 'Move the figures'}</button>]
}
/** Warm-up or stretches, one picture each. */
function Preps({ title, list, on }: { title: string; list: Prep[]; on: boolean }) {
  return <section className="gprep"><h3>{title}<small>{prepMin(list)} min</small></h3><ol>{list.map(p => <li key={p.ex}><div className="gart"><MoveArt ex={p.ex} still={!on} /></div><b>{p.ex}</b><span>{p.sec ? (p.n >= 60 ? `${p.n / 60} min` : `${p.n} s`) : `${p.n} times`}{p.each && ' each side'}</span><small>{p.how}</small></li>)}</ol></section>
}
/** The body on one side, the exercises on the other. Pick an exercise to see its muscles, or a muscle to see its exercises. */
export function WorkView({ g, children }: { g: GymDay; children?: ReactNode }) {
  const { state } = useApp(), [pick, setPick] = useState<{ ex?: string; m?: Muscle }>({}), all = musclesOf(g.moves), [moving, flip] = useMoving(), one = g.moves.find(m => m.ex === pick.ex), sets = useMemo(() => nextSets(state.gym, g.part, g.d, g.stage, g.sets, g.light, g.no), [state.gym, g.part, g.d, g.stage, g.sets, g.light, g.no])
  const glow = one ? glowOf(one.main, one.help) : glowOf(all.main, all.help), hit = (m: Move) => !pick.m || m.main.includes(pick.m) || m.help.includes(pick.m), by = pick.m ? g.moves.filter(hit) : []
  return <div className="work"><div className="work-l"><BodyMap glow={glow} on={pick.m} onPick={m => setPick(p => (p.m === m ? {} : { m }))} label={`${g.name}: works ${names(all.main)}`} />
      <ul className="legend inline"><li><u className="k coral" />Works hard</li><li><u className="k mid" />Helps</li><li><u className="k grey" />Rests</li></ul>
      <div className="work-t" aria-live="polite">{pick.m ? <><b>{MUSCLES[pick.m][0]}</b><p>{MUSCLES[pick.m][1]}. {by.length ? `Here: ${by.map(m => exLow(m.ex)).join(', ')}.` : 'It rests in this workout.'}</p></> : one ? <><b>{one.ex}</b><p>Trains {names(one.main)}{one.help.length ? `. ${names(one.help)[0].toUpperCase() + names(one.help).slice(1)} ${one.help.length > 1 ? 'help' : 'helps'}` : ''}.</p></> : <><b>{all.main.length} muscle groups work, {all.help.length} help</b><p>Tap a muscle or an exercise to see how they belong together.</p></>}</div>
      <div className="chips small">{all.main.map(m => <button type="button" key={m} aria-pressed={pick.m === m} onClick={() => setPick(p => (p.m === m ? {} : { m }))}>{MUSCLES[m][0]}</button>)}</div></div>
    <div className="work-r">{children}<Preps title="Warm-up" list={WARM[g.part]} on={moving} /><header className="gmh"><h3>The exercises</h3>{flip}</header><ol className="gmoves">{g.moves.map(m => { const x = sets.find(v => v.ex === m.ex)!, heavy = m.heavy && g.stage >= HEAVY
      return <li key={m.ex} className={cx(!hit(m) && 'off', pick.ex === m.ex && 'on')}><button type="button" aria-pressed={pick.ex === m.ex} aria-expanded={pick.ex === m.ex} aria-label={`Show ${m.ex} large`} className="gart" onClick={() => setPick(p => (p.ex === m.ex ? {} : { ex: m.ex }))}><MoveArt ex={m.ex} still={!moving} /></button>
        <div><b>{m.ex}{heavy && <i className="tag">heavy</i>}</b><small>{m.how}</small><small className="alt">Or: {m.instead}</small></div>
        <span>{setsOf(m, g)} × {amount(m, x)}<small>{m.free ? 'body weight' : x.kg ? `${km(x.kg)} kg` : m.start ? `try ${m.start}` : 'light weight'}</small></span>
        {pick.ex === m.ex && <div className="gmore"><div className="gart"><MoveArt ex={m.ex} still={!moving} /></div><div><dl><div><dt>Get ready</dt><dd>{m.set}</dd></div><div><dt>Move</dt><dd>{m.how}</dd></div><div><dt>Avoid</dt><dd>{m.avoid}</dd></div></dl><p><Figure side={FACE[m.main[0]]} glow={glowOf(m.main, m.help)} label={`Works ${names(m.main)}`} /><span>Trains {names(m.main)}{m.help.length > 0 && `, with help from ${names(m.help)}`}</span></p></div></div>}</li> })}</ol><Preps title="Cool-down" list={COOL[g.part]} on={moving} /></div></div>
}
export function GymRules({ g }: { g: GymDay }) {
  const x = STAGES[g.stage]
  return <><p className="why">{g.light ? 'A lighter week, for running and for the gym. Two sets with the weights of last time.' : g.calm ? 'Your biggest running week of this block, so the legs do one set less.' : x.text}</p>
    <details className="grules"><summary>Before you start</summary><ul className="ticks"><li>Do the warm-up, then one light set of the first exercise</li><li>Breathe out when you push or pull, breathe in on the way back</li><li>Rest {g.stage >= HEAVY ? 'two to three' : 'one to two'} minutes between sets</li><li>Go up in weight only when every repetition is clean</li><li>Sharp pain means stop. Sore muscles for a day or two are normal. Stretching afterwards feels good, but it does not take that soreness away</li></ul></details></>
}
/** What to log for a planned workout: this time's sets and weights, ready to change. */
export function useDraft() {
  const { state, today } = useApp()
  return (g: GymDay, d = today): GymSession => state.gym.find(v => v.part === g.part && weekStart(v.d) === weekStart(d)) ?? { id: uid(), d, name: `${PART_NAME[g.part]} ${g.no}`, part: g.part, sets: nextSets(state.gym, g.part, d, g.stage, g.sets, g.light, g.no) }
}

/** The session card of a gym day in the plan. */
export function GymSess({ d, onEdit }: { d: string; onEdit: () => void }) {
  const { state, today, update } = useApp(), g = useGymDay()(d), draft = useDraft(), [log, setLog] = useState<GymSession | null>(null), [on, setOn] = useState(false); if (!g) return null
  const past = d <= today
  return <Card className="sess"><header className="sess-h"><span className="blob lg yellow"><Barbell size={26} /></span><div><h2>{g.name}</h2><p>{d === today ? 'Today' : dayLong(d)}, plan {g.no}</p></div>
      <dl><div><dt>Time</dt><dd>{g.min}<small>min</small></dd></div><div><dt>Exercises</dt><dd>{g.moves.length}</dd></div><div><dt>Step</dt><dd>{g.stage + 1}<small>of {STAGES.length}</small></dd></div></dl>
      <div className="row sess-go">{!g.went && d >= today && <Btn onClick={() => update(`${g.name} skipped`, q => { q.plan.gyms = { ...q.plan.gyms, [d]: 'off' } })}><SkipForward />Skip</Btn>}<Btn onClick={onEdit} disabled={d < today}><PencilSimple />Change</Btn>{past && <Btn kind={d === today && !g.done ? 'soft' : 'main'} onClick={() => setLog(structuredClone(draft(g, d)))}>{g.done ? 'Edit log' : 'Log it'}</Btn>}{d === today && !g.done && <Btn kind="main" onClick={() => setOn(true)}><Play weight="fill" />Start workout</Btn>}</div></header>
    {g.went && <div className="result"><h3>{g.done ? 'Workout done' : 'Your watch recorded a workout'}</h3><ul>{state.gym.filter(v => v.part === g.part && weekStart(v.d) === weekStart(d)).map(v => <li key={v.id}><b>{v.sets.length}</b>sets, {int(volume(v))} kg moved{v.d !== d && `, on ${dayLong(v.d)}`}</li>)}{!g.done && <li>Log your weights, so the next workout can build on them</li>}</ul></div>}
    <WorkView g={g}><GymRules g={g} /></WorkView>
    {log && <Log g={log} set={setLog} old={state.gym.some(v => v.id === log.id)} />}{on && <Guide g={g} onClose={() => setOn(false)} />}</Card>
}
/** The workout on the Today page. */
export function GymToday({ d }: { d: string }) {
  const { state } = useApp(), g = useGymDay()(d), draft = useDraft(), [log, setLog] = useState<GymSession | null>(null), [on, setOn] = useState(false); if (!g) return null
  const all = musclesOf(g.moves)
  return <><div className="gtoday"><div><p className="hero">{g.min}<span>min</span></p><p className="sub">Plan {g.no}, {g.moves.length} exercises: {g.moves.map(m => exLow(m.ex)).join(', ')}</p></div><BodyMap small glow={glowOf(all.main, all.help)} label={`Works ${names(all.main)}`} /></div>
    <div className="row">{!g.done && <Btn kind="main" onClick={() => setOn(true)}><Play weight="fill" />Start workout</Btn>}<Btn kind={g.done ? 'main' : 'soft'} onClick={() => setLog(structuredClone(draft(g, d)))}>{g.done ? 'Edit log' : 'Log it'}</Btn><Btn onClick={() => go('gym')}>See every exercise<ArrowRight weight="bold" size={15} /></Btn></div>
    {log && <Log g={log} set={setLog} old={state.gym.some(v => v.id === log.id)} />}{on && <Guide g={g} onClose={() => setOn(false)} />}</>
}

/* ---- the week in your body ---- */

export interface BodyDay { d: string; what: 'gym' | 'run' | 'long' | 'rest' | 'off'; name: string; note: string; glow: Partial<Record<Muscle, Glow>>; mend: Muscle[]; gym: DayGym | null; km: number; run: boolean; long: boolean }
/** `run`: a run on the next day. `long`: a long run on the day before. */
/** What a day does to your body. A rest day shows the whole body at rest, and stronger what still repairs from the two days before. */
export function useBodyDay() {
  const { plan, runs, today, state } = useApp(), of = useGymDay()
  return useMemo(() => {
    const load = (d: string) => { const x = plan.byDate.get(d), did = d <= today ? kmOn(runs, d) : 0, g = of(d), k = did >= 0.5 ? did : d >= today && x && !x.paused ? x.km : 0; return { x, k, g: g && (d >= today || g.went) ? g : null, did } }
    const tired = (d: string): Muscle[] => [...new Set([1, 2].flatMap(n => { const y = load(addDays(d, -n)); return [...(y.g ? musclesOf(y.g.moves).main : []), ...(y.k > 0 && (n === 1 || y.x?.kind === 'long') ? RUN_MUSCLES : [])] }))]
    return (d: string): BodyDay => {
      const { x, k, g } = load(d), all = g ? musclesOf(g.moves) : null, near = { run: load(addDays(d, 1)).k > 0, long: load(addDays(d, -1)).x?.kind === 'long' }, run = Object.fromEntries(RUN_MUSCLES.map(m => [m, 'run' as Glow])), mend = tired(d)
      if (x?.paused || d < state.settings.started) return { d, what: 'off', name: x?.paused ? 'Paused' : 'Before the plan', note: '', glow: {}, mend, gym: null, km: 0, ...near }
      if (g && all) return { d, what: 'gym', name: `${g.name} ${g.no}`, note: `${g.min} min`, glow: { ...(k > 0 ? run : {}), ...glowOf(all.main, all.help) }, mend, gym: g, km: k, ...near }
      if (k > 0) return { d, what: x?.kind === 'long' ? 'long' : 'run', name: x?.kind === 'long' ? 'Long run' : x?.kind === 'test' ? 'MAF test' : 'Easy run', note: `${km(k)} km`, glow: run, mend, gym: null, km: k, ...near }
      return { d, what: 'rest', name: 'Full rest', note: 'whole body', glow: { ...Object.fromEntries((Object.keys(MUSCLES) as Muscle[]).map(m => [m, 'rest' as Glow])), ...Object.fromEntries(mend.map(m => [m, 'mend' as Glow])) }, mend, gym: null, km: 0, ...near }
    }
  }, [plan, runs, today, state.settings.started, of])
}
/** What to do on a day, in plain words. */
export function Advice({ b }: { b: BodyDay }) {
  const { today } = useApp(), [on, setOn] = useState(false), when = b.d === today ? 'Today' : dayLong(b.d)
  const [title, text, list]: [string, string, string[]] = b.what === 'gym' ? [`${b.name}, ${b.note}`, `Trains ${names(musclesOf(b.gym!.moves).main)}.`, [b.gym!.part === 'lower' ? (b.run ? 'Keep tomorrow’s run short and very easy. Legs need up to two days when you are new to this' : 'No run tomorrow. Legs need up to two days when you are new to this') : b.long ? 'Your legs rest from the long run while your upper body works' : 'Your legs rest while your upper body works', 'Eat something with protein within a few hours', 'Stop every set with a few repetitions left']]
    : b.what === 'rest' ? ['Full-body rest', b.mend.length ? `Now your body repairs: ${names(b.mend)}. This is when you get stronger.` : 'Nothing is tired. Enjoy the free day.', ['No run and no gym', 'A 20-minute walk and the easy stretches are welcome', 'Go to bed early. Good sleep helps you recover']]
    : b.what === 'off' ? [b.name, 'Nothing is planned on this day.', []]
    : [`${b.name}, ${b.note}`, `Trains ${names(RUN_MUSCLES)}. Your upper body rests.`, [b.what === 'long' ? 'Start slower than you want to' : 'Stay under your ceiling. You can speak in full sentences', b.run ? 'Leave something for tomorrow’s run' : 'No run tomorrow, so your legs can recover']]
  return <div className="advice"><div><small>{when}</small><h3>{title}</h3><p>{text}</p>{b.what === 'rest' && <Btn onClick={() => setOn(true)}><Play weight="fill" />Easy stretches, {prepMin(EASE)} min</Btn>}{on && <EaseGuide onClose={() => setOn(false)} />}</div>{list.length > 0 && <ul className="ticks">{list.map(t => <li key={t}>{t}</li>)}</ul>}</div>
}
export function WeekBodies() {
  const { today } = useApp(), of = useBodyDay(), [at, setAt] = useState(weekStart(today)), [sel, setSel] = useState(today), days = range(at, addDays(at, 6)).map(of), b = days.find(x => x.d === sel) ?? days[0], now = weekStart(today), list = useRef<HTMLOListElement>(null)
  // On the phone the week scrolls sideways, so it opens at the chosen day.
  useEffect(() => { const l = list.current, x = l?.querySelector<HTMLElement>('[aria-pressed=true]'); if (l && x) l.scrollLeft = x.offsetLeft - l.offsetLeft - (l.clientWidth - x.offsetWidth) / 2 }, [at])
  return <Card title="Your week in your body" className="gwide" side={<div className="tabs" role="group" aria-label="Week">{[now, addDays(now, 7)].map((w, i) => <button type="button" key={w} aria-pressed={at === w} onClick={() => { setAt(w); setSel(i ? w : today) }}>{i ? 'Next week' : 'This week'}</button>)}</div>}>
    <ol className="wbody" ref={list}>{days.map(x => <li key={x.d}><button type="button" aria-pressed={x.d === b.d} className={cx(x.d === today && 'now')} onClick={() => setSel(x.d)}><small>{DAYS[weekday(x.d)]} {Number(x.d.slice(8))}</small><BodyMap small glow={x.glow} label={`${x.name}, ${x.note}`} /><b>{x.name}</b><i>{x.note || '–'}</i></button></li>)}</ol>
    <ul className="legend inline"><li><u className="k coral" />Gym</li><li><u className="k green" />Run</li><li><u className="k aqua" />Repairs</li><li><u className="k aqua pale2" />Rests</li></ul>
    <Advice b={b} /></Card>
}
/** The session card of a day without run or gym. */
export function RestBody({ d, onEdit }: { d: string; onEdit: () => void }) {
  const { today } = useApp(), b = useBodyDay()(d)
  return <Card className="sess"><header className="sess-h"><span className="blob lg aqua"><Bed size={26} /></span><div><h2>Full-body rest</h2><p>{d === today ? 'Today' : dayLong(d)}</p></div>{d >= today && <div className="row sess-go"><Btn onClick={onEdit}><PencilSimple />Change</Btn></div>}</header>
    <div className="restb"><BodyMap glow={b.glow} label="The whole body rests" /><div><Advice b={b} /><ul className="legend inline"><li><u className="k aqua" />Repairs from the days before</li><li><u className="k aqua pale2" />Rests</li></ul><p className="aid"><Info size={18} /><span>A rest day is part of the plan, not a gap in it. If you miss a run, leave it out instead of putting it here.</span></p></div></div></Card>
}

const LIB = [...new Set([...MOVES.lower, ...MOVES.upper].map(m => m.ex)), ...MORE.map(m => m.ex)]
export function Log({ g, set, old }: { g: GymSession; set: (g: GymSession | null) => void; old: boolean }) {
  const { update, today } = useApp(), [ex, setEx] = useState(''), names = [...new Set(g.sets.map(x => x.ex))]
  const change = (i: number, v: Partial<GymSet>) => set({ ...g, sets: g.sets.map((x, j) => (j === i ? { ...x, ...v } : x)) }), add = (e: string) => { const l = g.sets.findLast(x => x.ex === e); set({ ...g, sets: [...g.sets, { ex: e, reps: l?.reps ?? moveOf(e)?.low ?? 8, kg: l?.kg ?? 0 }] }) }
  /** A weight typed in the first set also fills the sets below that had the same one. */
  const weigh = (i: number, kg: number) => { const { ex: e, kg: was } = g.sets[i]; set({ ...g, sets: g.sets.map((x, j) => (j === i || (j > i && x.ex === e && x.kg === was) ? { ...x, kg } : x)) }) }
  const days = [...new Set([...(g.d < addDays(today, -6) ? [g.d] : []), ...Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))])]
  return <Modal title={old ? 'Edit workout' : 'Log workout'} onClose={() => set(null)} foot={<>{old && <Btn onClick={() => { update('Workout removed', a => { a.gym = a.gym.filter(x => x.id !== g.id) }); set(null) }}><Trash />Remove</Btn>}<Btn kind="main" disabled={!g.sets.length || !g.name.trim()} onClick={() => { update(old ? 'Workout changed' : 'Workout logged', a => { a.gym = [...a.gym.filter(x => x.id !== g.id), g] }); set(null) }}>Save workout</Btn></>}>
    {g.part && !old && <p className="lead">These are your goals for this time. Change what was different, then save.</p>}
    {names.map(n => { const m = moveOf(n); return <section key={n} className="exercise"><header><h3>{n}</h3><button type="button" className="mini" onClick={() => add(n)}><Plus size={14} weight="bold" />Set</button></header>
      {m && !m.free && (m.hint || g.sets.some(x => x.ex === n && !x.kg)) && <p className="small muted">{m.hint && `${m.hint}. `}{g.sets.some(x => x.ex === n && !x.kg) && 'First time? Pick a weight you could lift four more times.'}</p>}
      {g.sets.map((x, i) => x.ex === n && <div key={i} className="setrow"><Stepper label={`${n} ${m?.sec ? 'seconds' : 'reps'}`} value={x.reps} onChange={v => change(i, { reps: v })} step={m?.sec ? 5 : 1} min={1} max={600} unit={m?.sec ? 'sec' : m?.each ? 'a side' : 'reps'} />{!(m?.free && !x.kg) && <Stepper label={`${n} weight`} value={x.kg} onChange={v => weigh(i, v)} step={2.5} max={500} unit="kg" />}<IconBtn label="Remove set" onClick={() => set({ ...g, sets: g.sets.filter((_, j) => j !== i) })}><X weight="bold" /></IconBtn></div>)}</section> })}
    <div className="field col"><b>Add exercise</b><div className="chips">{LIB.filter(e => !names.includes(e)).map(e => <button type="button" key={e} onClick={() => add(e)}>{e}</button>)}</div><form className="row" onSubmit={e => { e.preventDefault(); if (ex.trim()) { add(ex.trim()); setEx('') } }}><input className="input" placeholder="Another exercise" aria-label="Another exercise" maxLength={40} value={ex} onChange={e => setEx(e.target.value)} /><Btn type="submit" disabled={!ex.trim()}>Add</Btn></form></div>
    <label className="field col"><b>Name</b><input className="input" maxLength={60} value={g.name} onChange={e => set({ ...g, name: e.target.value })} /></label>
    <div className="field col"><b>Day</b><div className="chips days">{days.map(d => <button type="button" key={d} aria-pressed={d === g.d} onClick={() => set({ ...g, d })}>{d === today ? 'Today' : short(d)}</button>)}</div></div>
  </Modal>
}
