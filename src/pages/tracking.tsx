import { useMemo, useRef, useState } from 'react'
import { CheckCircle, FirstAidKit, Moon, PencilSimple, Plus, Scales, Sneaker, Target, Trash, WarningCircle } from '@phosphor-icons/react'
import type { Activity, Shoe } from '../../shared/types.ts'
import { addDays, DAYS, diffDays, range, short, weekday } from '../../shared/dates.ts'
import { dateOf } from '../../shared/maf.ts'
import { LEVELS, pains, serious, spotName } from '../../shared/score.ts'
import { goalRange, MAX_RATE, planAt, reachOn, shoeOf, shoeUse, sleepHabit, tooFast, weighed, weightRate, wearAgain, wearFrom, wearStop, type ShoeUse } from '../../shared/track.ts'
import { useApp } from '../store.tsx'
import { Btn, Calendar, Card, cx, IconBtn, Modal, Stepper, Switch } from '../ui.tsx'
import { Spark } from '../charts.tsx'
import { dateLong, TimeChart, type Panel } from '../statcharts.tsx'
import { int, km, uid } from '../format.ts'
import { AddSleep, SleepSheet, SleptList } from '../sleepadd.tsx'
import { PageHead } from '../head.tsx'
import { go } from '../shell.tsx'

export function Tracking(_: { arg: string }) {
  return <><PageHead title="Tracking" /><div className="tracking"><div><Shoes /><Sleep /></div><div><WeightCard /><PainLog /></div></div></>
}

/* ---- shoes ---- */
const FIRST = '2015-01-01', one = (v: number) => v.toFixed(1)
/** The day a pair became your usual one for the first time. */
const since = (wear: { d: string; id: string }[] | undefined, id: string) => (wear ?? []).filter(w => w.id === id).map(w => w.d).sort()[0]

function Shoes() {
  const { state, runs, today, update } = useApp(), [edit, setEdit] = useState<Shoe | 'new' | null>(null), [old, setOld] = useState(false)
  const all = useMemo(() => shoeUse(state, runs, today), [state, runs, today]), live = all.filter(u => !u.shoe.gone), gone = all.filter(u => u.shoe.gone)
  const wearNow = (s: Shoe) => update(`You wear ${s.name} from today`, a => { a.wear = wearFrom(a.wear, s.id, today) })
  const row = (u: ShoeUse) => { const { shoe: s } = u, end = u.part >= 1, near = u.part >= 0.85
    return <li key={s.id} className={cx('shoe', s.gone && 'gone')}>
      <span className={cx('blob', s.gone ? 'white' : end ? 'coral' : near ? 'yellow' : 'green')}><Sneaker size={22} /></span>
      <div className="shoe-b">
        <header><h3>{s.name}</h3>{u.now && <span className="tag good">Wearing now</span>}<IconBtn label={`Change ${s.name}`} onClick={() => setEdit(s)}><PencilSimple /></IconBtn></header>
        <p className="shoe-km"><b>{int(u.km)}</b> of {int(s.limit)} km</p>
        <div className={cx('bar', !s.gone && (end ? 'end' : near && 'near'))} role="img" aria-label={`${Math.round(u.part * 100)}% of ${s.limit} km`}><i style={{ width: `${Math.min(100, u.part * 100)}%` }} /></div>
        <p className="small muted">{u.runs} {u.runs === 1 ? 'run' : 'runs'}{u.last ? `, last on ${dateLong(u.last)}` : ''}{s.gone ? `. Stopped ${dateLong(s.gone)}` : u.weeks != null ? `. About ${u.weeks} ${u.weeks === 1 ? 'week' : 'weeks'} left` : ''}</p>
        {!s.gone && near && <p className="warnline"><WarningCircle />{end ? 'This pair has reached its distance. Time for new ones.' : `${int(s.limit - u.km)} km left. Start looking for the next pair.`}</p>}
        {!s.gone && !u.now && <Btn onClick={() => wearNow(s)}>Wear from today</Btn>}
      </div></li> }
  return <Card title="Shoes" icon={<Sneaker />} className="shoes" side={all.length > 0 && <Btn onClick={() => setEdit('new')}><Plus weight="bold" />Add pair</Btn>}>
    {all.length ? <>{live.length ? <ul>{live.map(row)}</ul> : <p className="muted">No pair in use.</p>}
      {gone.length > 0 && <><button type="button" className="link" aria-expanded={old} onClick={() => setOld(!old)}>{old ? 'Hide old pairs' : `Old pairs (${gone.length})`}</button>{old && <ul>{gone.map(row)}</ul>}</>}</>
    : <div className="empty"><span className="blob lg green"><Sneaker size={28} /></span><p>Add the pair you run in. Every run then counts towards its distance, and you hear in time when to change.</p><Btn kind="main" onClick={() => setEdit('new')}><Plus weight="bold" />Add your shoes</Btn></div>}
    {edit && <ShoeSheet shoe={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
  </Card>
}

function ShoeSheet({ shoe, onClose }: { shoe?: Shoe; onClose: () => void }) {
  const { state, runs, today, update } = useApp(), was = shoe && since(state.wear, shoe.id)
  const [name, setName] = useState(shoe?.name ?? ''), [start, setStart] = useState(shoe?.start ?? 0), [limit, setLimit] = useState(shoe?.limit ?? 600), [use, setUse] = useState(shoe ? !!was : true), [from, setFrom] = useState(was ?? today), [pick, setPick] = useState(false), [sure, setSure] = useState(false), [miss, setMiss] = useState(false), field = useRef<HTMLInputElement>(null)
  const n = runs.filter(r => dateOf(r) >= from), ready = name.trim().length > 0
  const save = () => {
    if (!ready) { setMiss(true); field.current?.focus(); return }
    const s: Shoe = { ...shoe, id: shoe?.id ?? uid(), name: name.trim(), start, limit }
    update(shoe ? `${s.name} saved` : `${s.name} added`, a => {
      a.shoes = shoe ? (a.shoes ?? []).map(x => (x.id === s.id ? s : x)) : [...(a.shoes ?? []), s]
      const wear = a.wear ?? []
      if (!use) a.wear = wear.filter(w => w.id !== s.id)
      else if (from !== was) a.wear = wearFrom(wear.filter(w => !(w.id === s.id && w.d === was)), s.id, from)
    }); onClose()
  }
  const stop = () => { update(`You stopped using ${shoe!.name}`, a => { a.shoes = a.shoes!.map(x => (x.id === shoe!.id ? { ...x, gone: today } : x)); a.wear = wearStop(a.wear, shoe!.id, today) }); onClose() }
  const again = () => { update(`${shoe!.name} is back in use`, a => { a.shoes = a.shoes!.map(({ gone, ...x }) => (x.id === shoe!.id ? x : { ...x, ...(gone ? { gone } : {}) })); a.wear = wearAgain(a.wear, shoe!.id, shoe!.gone!) }); onClose() }
  const drop = () => { update(`${shoe!.name} deleted`, a => { a.shoes = a.shoes!.filter(x => x.id !== shoe!.id); a.wear = (a.wear ?? []).map(w => (w.id === shoe!.id ? { ...w, id: '' } : w)); for (const k of Object.keys(a.wore ?? {})) if (a.wore![k] === shoe!.id) delete a.wore![k] }); onClose() }
  return <Modal title={sure ? 'Delete pair' : shoe ? 'Change pair' : 'Add a pair'} onClose={onClose} foot={sure ? <><Btn onClick={() => setSure(false)}>Keep it</Btn><Btn kind="main" onClick={drop}><Trash />Delete pair</Btn></> : <Btn kind="main" onClick={save}>Save pair</Btn>}>
    {sure ? <p className="lead">Delete {shoe!.name}? Its runs stay, but they no longer belong to a pair. If you only stopped wearing it, choose “Stop using” instead.</p> : <>
      <label className="field col"><b>Name</b><input ref={field} aria-invalid={miss && !ready} className="input" maxLength={40} placeholder="Brand and model" value={name} onChange={e => setName(e.target.value)} />{miss && !ready && <span className="warnline" role="alert"><WarningCircle />Give the pair a name first.</span>}</label>
      <div className="field"><div><b>Already on them</b><small>Distance before you added them here</small></div><Stepper label="km already on them" value={start} onChange={setStart} step={10} max={3000} unit="km" /></div>
      <div className="field"><div><b>Change at</b><small>Most pairs last 500 to 800 km</small></div><Stepper label="distance to change at" value={limit} onChange={setLimit} step={50} min={100} max={2000} unit="km" /></div>
      {!shoe?.gone && <><div className="field"><div><b>Use for all runs from a date</b><small>You can still pick another pair for one run</small></div><Switch label="Use for all runs from a date" on={use} onChange={setUse} /></div>
        {use && <div className="field"><div><b>{from === today ? 'From today' : `From ${dateLong(from)}`}</b><small>{n.length ? `${n.length} ${n.length === 1 ? 'run' : 'runs'} since then, ${km(n.reduce((s, r) => s + r.km, 0))} km` : 'No runs since then yet'}</small></div><Btn onClick={() => setPick(!pick)}>{pick ? 'Close' : 'Change date'}</Btn></div>}
        {use && pick && <Calendar from={from} min={FIRST} max={today} years onPick={d => { setFrom(d); setPick(false) }} />}</>}
      {shoe && <div className="row shoe-more">{shoe.gone ? <Btn onClick={again}>Use again</Btn> : <Btn onClick={stop}>Stop using</Btn>}<Btn onClick={() => setSure(true)}><Trash />Delete</Btn></div>}</>}
  </Modal>
}

/** Which pair one run was done in. Shows nothing until you add shoes. */
export function ShoePick({ run }: { run: Activity }) {
  const { state, update } = useApp(), d = dateOf(run), all = state.shoes ?? [], own = state.wore?.[run.id], usual = all.find(s => s.id === shoeOf({ wear: state.wear }, run))
  if (!all.length || run.sport !== 'run') return null
  const can = all.filter(s => !s.gone || d <= s.gone || s.id === own)
  const set = (v: string) => update(v === 'auto' ? 'This run uses your usual pair' : v ? `This run was in ${all.find(s => s.id === v)!.name}` : 'This run has no pair', a => { const w = { ...a.wore }; if (v === 'auto') delete w[run.id]; else w[run.id] = v; a.wore = w })
  return <label className="shoepick"><Sneaker size={20} /><b>Shoes</b><select value={own ?? 'auto'} onChange={e => set(e.target.value)}><option value="auto">{usual ? `${usual.name} (usual)` : 'No usual pair'}</option>{can.filter(s => s.id !== usual?.id || own === s.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}{(usual || own === '') && <option value="">No pair</option>}</select></label>
}

/* ---- weight ---- */
const kgText = (v: number) => one(v), signed = (v: number) => `${v > 0.005 ? '+' : v < -0.005 ? '−' : ''}${Math.abs(v).toFixed(2)}`
function useWeight() {
  const { data, state, today } = useApp(), ws = useMemo(() => weighed(data.days, state.weights), [data.days, state.weights]), last = ws.at(-1), rate = useMemo(() => weightRate(ws, today), [ws, today]), aim = state.aim
  const now = last?.trend ?? null, down = !!aim && aim.goal < aim.from, there = !!aim && now != null && last!.d >= aim.d && (down ? now <= aim.goal + 0.05 : now >= aim.goal - 0.05), left = aim && now != null ? Math.abs(now - aim.goal) : null
  const fast = tooFast(rate, now), right = rate != null && !!aim && !fast && (down ? rate < -0.05 : rate > 0.05), eta = aim && !there && now != null ? (right ? reachOn(now, aim.goal, Math.abs(rate!), today) : reachOn(aim.from, aim.goal, aim.rate, aim.d)) : null
  return { ws, last, rate, aim, now, there, left, eta, right, fast, old: last ? diffDays(last.d, today) : null }
}

/** Your weight, its trend and the way to a goal. `small` is the version for the Today page. */
export function WeightCard({ small }: { small?: boolean }) {
  const { state, today, update } = useApp(), w = useWeight(), { ws, last, rate, aim, now, there, left, eta, fast, old } = w, [log, setLog] = useState(false), [goal, setGoal] = useState(false), mine = [...(state.weights ?? [])].sort((a, b) => b.d.localeCompare(a.d))
  const recent = ws.filter(x => x.d >= addDays(today, -90)), chart = useMemo(() => {
    const from = aim ? (addDays(aim.d, -30) < addDays(today, -90) ? addDays(aim.d, -30) : addDays(today, -90)) : addDays(today, -364), plan = aim ? reachOn(aim.from, aim.goal, aim.rate, aim.d) : today, shown = ws.filter(x => x.d >= from), start = shown[0] && !aim && shown[0].d > from ? shown[0].d : from
    const dates = range(start, plan > today ? plan : today), at = new Map(dates.map((d, i) => [d, i])), trend = dates.map((): number | null => null); shown.forEach(x => { trend[at.get(x.d)!] = x.trend })
    const panels: Panel[] = [{ h: 230, fmt: v => String(Math.round(v * 10) / 10), refs: aim ? [{ v: aim.goal, text: '' }] : undefined, series: [
      ...(aim ? [{ name: 'Planned', hue: 'green', dash: true, v: dates.map(d => planAt(aim, d)), fmt: (v: number) => `${one(v)} kg` }] : []),
      { name: 'Reading', hue: 'grey', pts: shown.map(x => ({ i: at.get(x.d)!, v: x.kg })), fmt: v => `${one(v)} kg` }, { name: 'Trend', hue: 'blue', v: trend, gap: 60, fmt: v => `${one(v)} kg` }] }]
    return { dates, panels, n: shown.length + (aim ? 2 : 0) }
  }, [ws, aim, today])
  const sheets = <>{log && <LogSheet onClose={() => setLog(false)} />}{goal && <GoalSheet onClose={() => setGoal(false)} onLog={() => { setGoal(false); setLog(true) }} />}</>
  const toGo = there ? 'Goal reached' : left != null ? `${kgText(left)} kg to go` : old != null && old > 7 ? `Last reading ${dateLong(last!.d)}` : 'Trend'

  if (small) return <Card className="weight-s" title="Weight" icon={<Scales />} side={<Btn onClick={() => setLog(true)}><Plus weight="bold" />Log</Btn>}>
    <div className="weight-sb"><button type="button" onClick={() => go('tracking')} aria-label={`Weight ${now != null ? `${kgText(now)} kg` : 'not recorded'}. Open Tracking`}><b className="metric">{now != null ? kgText(now) : '—'}<small>kg</small></b><span className="muted">{now != null ? toGo : 'No reading yet'}</span></button>{recent.length > 1 && <Spark values={range(recent[0].d, recent.at(-1)!.d).map(d => recent.find(x => x.d === d)?.trend ?? null)} hue="blue" />}</div>{sheets}</Card>
  return <Card title="Weight" icon={<Scales />} className="weight" side={<Btn onClick={() => setLog(true)}><Plus weight="bold" />Log weight</Btn>}>
    {last ? <>
      <dl className="facts3"><div data-tip={'Trend\nReadings go up and down with water and meals. The trend smooths that out'} tabIndex={0}><dt>Now</dt><dd>{kgText(now!)}<small>kg</small></dd></div>
        {aim && <div><dt>{there ? 'Goal' : 'To go'}</dt><dd>{there ? 'Reached' : <>{kgText(left!)}<small>kg</small></>}</dd></div>}
        <div data-tip={'Pace\nFrom your readings of the last six weeks. Needs three readings over two weeks'} tabIndex={0}><dt>Pace now</dt><dd>{rate != null ? <>{signed(rate)}<small>kg a week</small></> : '—'}</dd></div>
        {eta && <div><dt>{w.right ? 'At this pace' : 'Planned for'}</dt><dd>{short(eta)}<small>{eta.slice(0, 4)}</small></dd></div>}</dl>
      {fast && <p className="warnline"><WarningCircle />This is more than 1% of your weight a week. That is too fast for a runner. Eat a little more, above all around your runs.</p>}
      {there && <p className="aid"><CheckCircle size={20} /><span>You are at your goal. Now it is enough to stay here.</span></p>}
      {old! > 14 && <p className="aid"><Scales size={20} /><span>Your last reading is from {dateLong(last.d)}. Once a week, in the morning, is enough.</span></p>}
      {chart.n > 1 && <><TimeChart label="Weight, trend and plan" dates={chart.dates} panels={chart.panels} /><ul className="legend inline"><li><u className="k grey" />Reading</li><li><u className="k blue" />Trend</li>{aim && <><li><u className="k green" />Planned</li><li><u className="k goal" />Goal {km(aim.goal)} kg</li></>}</ul></>}
    </> : <div className="empty"><span className="blob lg blue"><Scales size={28} /></span><p>Write down your weight once a week. Two readings are enough for the first line.</p></div>}
    <div className="row weight-go">{aim ? <><Btn onClick={() => setGoal(true)}><Target />{there ? 'New goal' : 'Change goal'}</Btn><Btn onClick={() => update('Weight goal removed', a => { delete a.aim })}>Remove goal</Btn></> : last && <Btn onClick={() => setGoal(true)}><Target />Set a goal</Btn>}</div>
    {mine.length > 0 && <details className="readings"><summary>Your own readings ({mine.length})</summary><ul>{mine.slice(0, 30).map(x => <li key={x.d}><span>{dateLong(x.d)}</span><b>{one(x.kg)} kg</b><IconBtn label={`Delete reading of ${short(x.d)}`} onClick={() => update('Reading deleted', a => { a.weights = (a.weights ?? []).filter(v => v.d !== x.d) })}><Trash /></IconBtn></li>)}</ul></details>}
    {sheets}</Card>
}

function LogSheet({ onClose }: { onClose: () => void }) {
  const { today, update } = useApp(), { ws, last } = useWeight(), [d, setD] = useState(today), [kg, setKg] = useState(last?.kg ?? 75), [pick, setPick] = useState(false), have = ws.find(x => x.d === d)
  const save = () => { update(`${one(kg)} kg on ${short(d)} saved`, a => { a.weights = [...(a.weights ?? []).filter(x => x.d !== d), { d, kg }].sort((x, y) => x.d.localeCompare(y.d)) }); onClose() }
  return <Modal title="Log weight" onClose={onClose} foot={<Btn kind="main" onClick={save}>Save weight</Btn>}>
    <div className="kgbig"><Stepper label="weight" value={kg} onChange={setKg} step={0.1} min={30} max={250} unit="kg" /></div>
    <div className="field"><div><b>{d === today ? 'Today' : dateLong(d)}</b>{have && <small>Replaces {one(have.kg)} kg</small>}</div><Btn onClick={() => setPick(!pick)}>{pick ? 'Close' : 'Another day'}</Btn></div>
    {pick && <Calendar from={d} min={FIRST} max={today} years mark={new Map(ws.map(x => [x.d, 1]))} onPick={x => { setD(x); setPick(false) }} />}
    <p className="small muted">Best in the morning, before breakfast. One reading says little; the trend counts.</p>
  </Modal>
}

const RATES = [0.1, 0.2, 0.3, 0.4, MAX_RATE]
function GoalSheet({ onClose, onLog }: { onClose: () => void; onLog: () => void }) {
  const { state, today, update } = useApp(), { now, last, old } = useWeight(), aim = state.aim, base = Math.round((now ?? 75) * 10) / 10, r = goalRange(base), fit = (v: number) => Math.min(r.max, Math.max(r.min, v))
  const [goal, setGoal] = useState(fit(aim?.goal ?? Math.round((base - 2) * 2) / 2)), [rate, setRate] = useState(aim?.rate ?? 0.3), gap = Math.abs(goal - base)
  if (!last || old! > 30) return <Modal title="Weight goal" onClose={onClose} foot={<Btn kind="main" onClick={onLog}>Log weight</Btn>}><p className="lead">{last ? `Weigh yourself first. Your last reading is from ${dateLong(last.d)}.` : 'Weigh yourself first.'} A goal needs to know where you are today.</p></Modal>
  return <Modal title={aim ? 'Change goal' : 'Set a goal'} onClose={onClose} foot={<Btn kind="main" disabled={gap < 0.1} onClick={() => { update(`Goal of ${km(goal)} kg set`, a => { a.aim = { goal, from: base, d: today, rate } }); onClose() }}>Save goal</Btn>}>
    <div className="field"><div><b>Goal</b><small>You are at {one(base)} kg</small></div><Stepper label="goal weight" value={goal} onChange={setGoal} step={0.5} min={r.min} max={r.max} unit="kg" /></div>
    <p className="small muted">{goal <= r.min ? `${km(r.min)} kg is as low as one goal goes. Get there first, stay for a while, then look again.` : goal >= r.max ? `${km(r.max)} kg is as high as one goal goes.` : `One goal stays within a tenth of your weight: ${km(r.min)} to ${km(r.max)} kg.`}</p>
    <div className="field col"><div><b>Pace</b><small>Slow keeps your legs strong. Half a kilo a week is the most.</small></div><div className="chips rates">{RATES.map(v => <button type="button" key={v} aria-pressed={v === rate} onClick={() => setRate(v)}>{v}</button>)}</div><small>kg a week</small></div>
    {gap >= 0.1 && <dl className="change"><div><dt>There around</dt><dd><b>{dateLong(reachOn(base, goal, rate, today))}</b></dd></div><div><dt>{goal < base ? 'To lose' : 'To gain'}</dt><dd><b>{one(gap)} kg</b></dd></div></dl>}
  </Modal>
}

/* ---- sleep ---- */
function Sleep() {
  const [on, setOn] = useState<string | null>(null), { data, state, today } = useApp(), mine = [...(state.sleeps ?? [])].sort((a, b) => b.d.localeCompare(a.d) || b.bed - a.bed), goal = state.settings.sleepGoal, h = useMemo(() => sleepHabit(data.days, goal, today), [data.days, goal, today]), hm = (v: number) => { const m = Math.round(v * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
  const word = { good: 'at your goal', short: 'below your goal', none: 'not recorded', ahead: 'still to come' }
  const line = h.got < 20 ? `${30 - h.got} of the last 30 nights are missing. Wear your watch in bed, or tap a day to add the time yourself. With five nights a week, the app knows better when you need rest.` : h.good < h.got / 2 ? 'Most nights end below your goal. Going to bed half an hour earlier is the simplest change.' : h.row >= 7 ? `${h.row} nights in a row. Your recovery numbers are as good as they get.` : 'Good habit. Keep the watch on at night.'
  return <Card title="Sleep habit" icon={<Moon />} className="habit" side={<><span className="muted">goal {goal} h</span><AddSleep /></>}>
    <dl className="facts3"><div><dt>Recorded</dt><dd>{h.got}<small>of 30</small></dd></div><div><dt>In a row</dt><dd>{h.row}<small>{h.row === 1 ? 'night' : 'nights'}</small></dd></div><div><dt>This week</dt><dd>{h.week}<small>of {h.of}</small></dd></div><div><dt>At your goal</dt><dd>{h.good}<small>of {h.got}</small></dd></div></dl>
    <div className="nights" role="group" aria-label="Nights of the last five weeks, named by the morning you woke up">{[1, 2, 3, 4, 5, 6, 0].map(d => <span key={d} className="dow">{DAYS[d]}</span>)}
      {h.nights.map(n => <button type="button" key={n.d} disabled={n.state === 'ahead'} onClick={() => setOn(n.d)} className={cx(n.state, n.d === today && 'now', n.own && 'own')} aria-label={`${DAYS[weekday(n.d)]} ${short(n.d)}: ${n.h ? `${hm(n.h)}, ` : ''}${word[n.state]}${n.own ? ', added by you' : ''}. Add sleep`} data-tip={n.state === 'ahead' ? undefined : `${n.h ? `${hm(n.h)} h` : 'Not recorded'}\nNight to ${DAYS[weekday(n.d)]} ${short(n.d)}${n.h ? `, ${word[n.state]}` : ''}${n.own ? '\nAdded by you' : ''}`}>{n.h ? hm(n.h) : n.state === 'none' ? '–' : ''}</button>)}</div>
    <ul className="legend inline"><li><u className="nk good" />At your goal</li><li><u className="nk short" />Below</li><li><u className="nk none" />Not recorded</li>{h.nights.some(n => n.own) && <li><u className="nk own" />Added by you</li>}</ul>
    <p className="aid"><Moon size={20} /><span>{line}</span></p>
    {mine.length > 0 && <details className="readings"><summary>Sleep you added ({mine.length})</summary><SleptList list={mine.slice(0, 60)} days /></details>}
    {on && <SleepSheet d={on} onClose={() => setOn(null)} />}
  </Card>
}

/* ---- pain ---- */
function PainLog() {
  const { data, state, today } = useApp(), list = useMemo(() => pains(data.activities, state.feels, addDays(today, -59), today), [data.activities, state.feels, today]), bad = list.find(p => serious(p) && diffDays(p.last, today) <= 14)
  return <Card title="Pain log" icon={<FirstAidKit />} className="painlog" side={<span className="muted">60 days</span>}>
    {list.length ? <><ul className="painlist">{list.map(p => <li key={p.spot}><span className="dots" aria-hidden="true">{[1, 2, 3].map(i => <i key={i} className={cx(i <= p.level && 'on')} />)}</span><div><b>{spotName(p.spot)}</b><small>{LEVELS[p.level - 1]}, {p.n} {p.n === 1 ? 'time' : 'times'}</small></div><span className="muted">{short(p.last)}</span></li>)}</ul>
      {bad ? <p className="warnline"><WarningCircle /><span>Give your {spotName(bad.spot).toLowerCase()} a rest. If it hurts when you walk, or is still there after a week, see a doctor or physio.</span></p> : <p className="small muted">Small aches come and go. If one comes back, take it easy for a few days.</p>}</>
    : <div className="empty small"><p>No pain written down. After a run, tap “How it felt” to note it here.</p></div>}
  </Card>
}
