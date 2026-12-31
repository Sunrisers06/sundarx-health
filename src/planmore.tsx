import { useMemo, useState } from 'react'
import { ArrowRight, ArrowsClockwise, Barbell, Eye, Gift, Mountains, Ruler, XCircle } from '@phosphor-icons/react'
import type { PlanEdits } from '../shared/types.ts'
import { addDays, DAYS, DAYS_LONG, monthOf, range, short, weekday, weekStart } from '../shared/dates.ts'
import { BIG_STEPS, buildPlan, freeze, KIND_NAME, kmOn, longestRecent, outlook, type Plan } from '../shared/plan.ts'
import { fitWeek, isOpen, SURPRISES, surpriseOn } from '../shared/surprise.ts'
import { gymOn, PART_NAME } from '../shared/gym.ts'
import { useApp } from './store.tsx'
import { Btn, Card, cx, Modal, Switch, Tabs } from './ui.tsx'
import { int, km } from './format.ts'
import { dayLong } from './pages/shared.tsx'
import './planmore.css'

type Big = NonNullable<PlanEdits['big']>
const EVERY: [string, string][] = [['1', 'Every week'], ['2', 'Every 2 weeks'], ['4', 'Once a month']]
const far = (k: number) => (k > 21 ? '21 km' : `${k} km`)
const longs = (p: Plan, from: string) => [...p.byDate.values()].filter(x => x.kind === 'long' && x.d >= from && x.km > 0 && !x.paused && !x.pre).sort((a, b) => a.d.localeCompare(b.d))

type Rhythm = NonNullable<PlanEdits['rhythm']>
const HUE = { long: 'blue', test: 'yellow', race: 'pink', tempo: 'pink', easy: 'green', off: '' } as const
/** Fixed distances: most runs, recovery runs and the long run. The year target follows from them. */
export function Distances() {
  const { state, plan, runs, today, update } = useApp(), s = state.settings, old = state.plan.rhythm, last = old ?? state.plan.climb?.was, [main, setMain] = useState(last?.main ?? 5), [easy, setEasy] = useState(last?.easy ?? 3), [long, setLong] = useState(last?.long ?? 8)
  const same = old?.main === main && old.easy === easy && old.long === long, y0 = `${s.year}-01-01`
  // Days off you chose stay. Distances you changed by hand on days ahead give way to the new ones.
  const mine = Object.keys(state.plan.overrides).filter(d => d >= today && state.plan.overrides[d].km > 0 && ['easy', 'long'].includes(state.plan.overrides[d].kind) && kmOn(runs, d) < 0.5)
  const make = (p: PlanEdits, r: Rhythm | undefined) => { freeze(plan, p, s, today); for (const d of mine) { delete p.overrides[d]; if (p.works) delete p.works[d] } delete p.block; delete p.climb; if (r) p.rhythm = r; else delete p.rhythm }
  const next = (): Rhythm => ({ main, easy, long, from: today, was: old?.was ?? s.yearTarget })
  const trial = useMemo(() => { if (same) return { p: plan, e: state.plan }; const e = structuredClone(state.plan); make(e, next()); return { p: buildPlan(s, e, runs, today), e } }, [main, easy, long, state.plan, plan, runs, today]) // eslint-disable-line
  const at = trial.p.weeks.findIndex(w => addDays(w.start, 6) >= today), weeks = trial.p.weeks.slice(Math.max(0, at), Math.max(0, at) + 8), year = outlook(trial.p, s, trial.e, runs, today).forecast, target = Math.max(50, Math.floor(year / 50) * 50)
  const count = (k: (x: Plan['weeks'][number]['sessions'][number]) => boolean) => [...trial.p.byDate.values()].filter(x => x.d >= y0 && x.d >= today && !x.paused && x.km > 0 && k(x)).length
  const pick = (label: string, hint: string, v: number, set: (n: number) => void, xs: [number, string][]) => <div className="field col"><b>{label}</b><div className="chips">{xs.map(([k, t]) => <button type="button" key={k} aria-pressed={k === v} onClick={() => set(k)}>{t}</button>)}</div><small>{hint}</small></div>
  return <Card title="Your run distances" icon={<Ruler />} className="pmwide" side={old && <span className="tag good">On</span>}><p className="lead">Choose how far you run. The plan sets the days, the recovery runs and the lighter weeks.{state.plan.climb && ' It replaces the growing distances of your one plan. Your gym days stay.'}</p>
    <div className="pmpick">{pick('Most runs', 'Easy, under your ceiling', main, setMain, [[4, '4 km'], [5, '5 km'], [6, '6 km']])}{pick('Recovery runs', 'After the long run, and between', easy, setEasy, [[2, '2 km'], [3, '3 km'], [4, '4 km']].filter(([k]) => (k as number) < main) as [number, string][])}{pick('Long run', `Every ${DAYS_LONG[s.longDay]}`, long, setLong, [[7, '6 to 7 km'], [8, '7 to 8 km'], [10, '9 to 10 km']])}</div>
    <div className="pmweeks" role="table" aria-label="The next eight weeks"><div role="row" className="pmhead"><span role="columnheader">Week</span>{[1, 2, 3, 4, 5, 6, 0].map(d => <span role="columnheader" key={d}>{DAYS[d]}</span>)}<span role="columnheader">km</span></div>
      {weeks.map(w => <div role="row" key={w.start}><span role="rowheader">{short(w.start)}{w.light && <small>lighter</small>}</span>{range(w.start, addDays(w.start, 6)).map(d => { const x = trial.p.byDate.get(d), did = d <= today ? kmOn(runs, d) : 0, k = did >= 0.5 ? did : x && !x.paused && d >= today ? x.km : 0; return <span role="cell" key={d} className={cx('bk', k > 0 && x && (HUE[x.kind] || 'green'), k > 0 && x?.kind === 'easy' && k <= easy + 0.2 && 'soft')} data-tip={k > 0 && x ? `${dayLong(d)}\n${did >= 0.5 ? 'Run' : x.kind === 'easy' && k <= easy ? 'Recovery run' : KIND_NAME[x.kind]}, ${km(k)} km` : undefined}>{k > 0 ? km(k) : x && !x.paused && d >= today && gymOn(s, state.plan, d) ? <Barbell size={16} aria-label={PART_NAME[gymOn(s, state.plan, d)!]} /> : '–'}</span> })}<b role="cell">{km(range(w.start, addDays(w.start, 6)).reduce((n, d) => { const did = d <= today ? kmOn(runs, d) : 0, x = trial.p.byDate.get(d); return n + (did >= 0.5 ? did : x && !x.paused && d >= today ? x.km : 0) }, 0))}</b></div>)}</div>
    <ul className="legend inline pmkey"><li><u className="k green" />Easy run</li><li><u className="k soft" />Recovery</li><li><u className="k blue" />Long run</li><li><u className="k yellow" />MAF test</li></ul>
    <dl className="change"><div><dt>Rest of {s.year}</dt><dd><b>{count(x => x.kind !== 'long' && x.km > easy)} runs of about {main} km, {count(x => x.kind === 'long')} long, {count(x => x.kind === 'easy' && x.km <= easy)} recovery</b></dd></div><div><dt>Year target</dt><dd>{same ? null : <>{int(s.yearTarget)} km<ArrowRight weight="bold" size={14} /></>}<b>{int(same ? s.yearTarget : target)} km</b></dd></div></dl>
    {!same && mine.length > 0 && <p className="small muted pmhot">{mine.length} {mine.length === 1 ? 'distance' : 'distances'} you changed by hand will follow the new plan. Days off stay.</p>}
    <div className="row end">{old && <Btn onClick={() => update('Back to the plan from your year target', q => { make(q.plan, undefined); if (old.was) q.settings.yearTarget = old.was })}>Turn off</Btn>}<Btn kind="main" disabled={same} onClick={() => update(`Most runs are ${main} km now`, q => { make(q.plan, next()); q.settings.yearTarget = target })}>{old ? 'Save change' : 'Put it in my plan'}</Btn></div>
    <details className="pmwhy"><summary>Why like this</summary><p>Three weeks build and the fourth is lighter. A week is at most about 15% bigger than the one before, or 70% of your fullest week of the past eight, so a quiet month starts with more recovery runs. The long run grows by at most 10% over your longest run of the past 30 days. In a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110" target="_blank" rel="noreferrer">study of 5,205 runners</a>, bigger jumps came with more injuries. The week limits are this app’s own choice. Miss some weeks, and the plan gets smaller by itself.</p></details></Card>
}

/** Grow the long run to 10, 15 or 21 km, then keep it weekly, every two weeks or monthly. */
export function LongGoal() {
  const { state, plan, runs, today, update } = useApp(), s = state.settings, old = state.plan.big, [goal, setGoal] = useState(old?.km ?? 10), [every, setEvery] = useState<string>(String(old?.every ?? 2))
  const same = old?.km === goal && String(old?.every) === every
  // Weeks behind you stay as they were. Long runs of the four-week block make room for the new ones.
  const make = (p: PlanEdits, big: Big | undefined) => { freeze(plan, p, s, today); if (big) p.big = big; else delete p.big; for (const d of p.block?.days ?? []) if (d >= today && p.overrides[d]?.kind === 'long') { delete p.overrides[d]; if (p.works) delete p.works[d] } }
  const trial = useMemo(() => { if (same) return { p: plan, e: state.plan }; const e = structuredClone(state.plan); make(e, { km: goal, every: Number(every) as Big['every'], from: today }); return { p: buildPlan(s, e, runs, today), e } }, [goal, every, state.plan, plan, runs, today]) // eslint-disable-line
  const xs = longs(trial.p, today), now = longestRecent(runs, addDays(today, 1)), steps = BIG_STEPS.filter(k => k <= goal).map(k => ({ k, d: xs.find(x => x.km >= k - 0.3)?.d })), top = Math.max(...trial.p.weeks.map(w => w.km)), top0 = Math.max(...plan.weeks.map(w => w.km)), fore = (q: typeof trial) => outlook(q.p, s, q.e, runs, today).forecast
  const hot = steps.some(x => x.d && x.k >= 15 && monthOf(x.d) >= 3 && monthOf(x.d) <= 8)
  return <Card title="Longer long runs" icon={<Mountains />} side={old && <span className="tag good">On, {far(old.km)}</span>}><p className="lead">Pick a distance. Your {DAYS_LONG[s.longDay]} run grows to it in small steps, with an easier week in between.</p>
    <div className="field col"><b>Distance</b><div className="chips">{BIG_STEPS.map(k => <button type="button" key={k} aria-pressed={k === goal} onClick={() => setGoal(k)}>{far(k)}{k > 21 && ', half marathon'}</button>)}</div></div>
    <div className="field col"><b>How often, once you can run it</b><div className="chips">{EVERY.map(([v, l]) => <button type="button" key={v} aria-pressed={v === every} onClick={() => setEvery(v)}>{l}</button>)}</div><small>{every === '1' ? 'Every week, except in the lighter week.' : 'On the other weeks the long run is about a third shorter.'}</small></div>
    <ol className="pmsteps"><li><b>{km(now)} km</b><small>longest in 30 days</small></li>{steps.map(x => <li key={x.k} className={x.k === goal ? 'goal' : ''}><b>{far(x.k)}</b><small>{x.d ? `${short(x.d)}` : `not in ${s.year}`}</small></li>)}</ol>
    {xs.length > 0 && <p className="small muted">Next long runs: {xs.slice(0, 6).map(x => `${km(x.km)} km on ${short(x.d)}`).join(', ')}.</p>}
    <dl className="change"><div><dt>Biggest week</dt><dd>{same ? null : <>{km(top0)} km<ArrowRight weight="bold" size={14} /></>}<b>{km(top)} km</b></dd></div><div><dt>Year forecast</dt><dd>{same ? null : <>{int(fore({ p: plan, e: state.plan }))} km<ArrowRight weight="bold" size={14} /></>}<b>{int(fore(trial))} km</b></dd></div></dl>
    {hot && <p className="small pmhot">The longest steps fall between April and September. In heat, start before sunrise, carry water and go by heart rate, not pace.</p>}
    <div className="row end">{old && <Btn onClick={() => update('Long runs are back to the normal plan', q => make(q.plan, undefined))}>Turn off</Btn>}<Btn kind="main" disabled={same} onClick={() => update(`Your long run grows to ${far(goal)}`, q => make(q.plan, { km: goal, every: Number(every) as Big['every'], from: today }))}>{old ? 'Save change' : 'Put it in my plan'}</Btn></div>
    <details className="pmwhy"><summary>Why like this</summary><p>No long run is more than 10% longer than your longest of the past 30 days. In a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110" target="_blank" rel="noreferrer">study of 5,205 runners</a>, bigger jumps came with more injuries. In a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7496388" target="_blank" rel="noreferrer">Dutch study of half marathon runners</a>, longer long runs went with faster times and no clear rise in injuries. Each distance is kept for four weeks before the next. That pause, and the size of the weeks around it, are this app’s own choices. If you miss runs, the next steps get smaller by themselves.</p></details></Card>
}

/** One easy day gets a small game. */
export function SurpriseSet() {
  const { state, plan, today, update } = useApp(), o = state.plan.surprise, next = useMemo(() => [...plan.byDate.keys()].filter(d => d >= today).sort().find(d => surpriseOn(plan, state.plan, d)), [plan, state.plan, today])
  const set = (every: 'off' | 'week' | 'month') => update(every === 'off' ? 'Surprise runs are off' : `One surprise a ${every}`, q => { if (every === 'off') delete q.plan.surprise; else q.plan.surprise = { ...q.plan.surprise, every, from: q.plan.surprise?.from ?? today } })
  return <Card title="Surprise runs" icon={<Gift />} side={o && <span className="tag good">On</span>}><p className="lead">One easy run becomes a small game: a new street, a photo hunt, a run without looking at the pace. You see which one on the day.</p>
    <Tabs label="How often" value={o?.every ?? 'off'} onChange={set} options={[['off', 'Off'], ['week', 'Every week'], ['month', 'Every month']]} />
    {o && <p className="aid pmnext"><Gift size={18} /><span>{next ? <><b>Next one: {next === today ? 'today' : dayLong(next)}</b> Open that day in the week view to see it or to swap it.</> : 'No easy run left for a surprise this year.'}</span></p>}
    <p className="small muted pmhot">{SURPRISES.length} different runs, all easy and under your ceiling. Distance and points stay as planned.</p>
    <details className="pmwhy"><summary>Why like this</summary><p>In a <a href="https://researchportal.bath.ac.uk/en/publications/variety-support-and-exercise-adherence-behavior-experimental-and-/" target="_blank" rel="noreferrer">six-week trial with 121 students</a>, people with more variety in their program kept to it better. The studies are small, so take it as a way to keep running fun, not as extra fitness.</p></details></Card>
}

export function useSurprise(d: string) {
  const { state, plan, today } = useApp()
  return useMemo(() => { const x = surpriseOn(plan, state.plan, d); return x && { x, open: isOpen(state.plan, d, today) } }, [plan, state.plan, d, today])
}
/** The surprise of a day, on its session card and on Today. */
export function SurpriseNote({ d }: { d: string }) {
  const { today, update } = useApp(), v = useSurprise(d); if (!v) return null
  const { x, open } = v
  return <section className="surprise"><span className="blob lg pink"><Gift size={24} /></span><div><h3>{open ? x.name : 'A surprise run'}</h3>{open ? <><p>{x.text}</p><ul className="ticks">{x.how.map(t => <li key={t}>{t}</li>)}</ul></> : <p>Same distance, same easy effort, with a small twist. It opens on {dayLong(d)}.</p>}</div>
    <div className="row tight">{!open && <Btn kind="white" onClick={() => update('', q => { const o = q.plan.surprise!; o.open = [...(o.open ?? []), d] })}><Eye />Show it now</Btn>}{open && d >= today && <Btn kind="white" onClick={() => update('', q => { const o = q.plan.surprise!; o.more = { ...o.more, [d]: (o.more?.[d] ?? 0) + 1 }; if (d > today && !o.open?.includes(d)) o.open = [...(o.open ?? []), d] })}><ArrowsClockwise />Another one</Btn>}</div></section>
}

/** Tick the days you cannot run; the plan of that week makes room. */
export function BusySheet({ week, onClose }: { week: string; onClose: () => void }) {
  const { state, plan, runs, today, update } = useApp(), s = state.settings, now = weekStart(today), [at, setAt] = useState(week < now ? now : week), [busy, setBusy] = useState<Set<string>>(new Set()), [less, setLess] = useState(false)
  const weeks = [now, addDays(now, 7), ...(week > addDays(now, 7) ? [week] : [])].filter(w => plan.weeks.some(q => q.start === w)), can = (d: string) => { const x = plan.byDate.get(d); return !!x && d >= today && d >= s.started && !x.paused && kmOn(runs, d) < 0.5 }
  const fit = useMemo(() => fitWeek(plan, state.plan, at, busy, today, d => kmOn(runs, d) >= 0.5, less, d => gymOn(s, state.plan, d)), [plan, state.plan, at, busy, today, runs, less]), keys = [...Object.keys(fit.set), ...Object.keys(fit.gyms)], gymAt = (d: string) => { const g = fit.gyms[d] ?? gymOn(s, state.plan, d); return g === 'off' ? null : g }
  const flip = (d: string) => setBusy(b => { const n = new Set(b); if (n.has(d)) n.delete(d); else n.add(d); return n })
  const save = () => { update(`${at === now ? 'This week' : `The week of ${short(at)}`} is changed`, q => { if (Object.keys(fit.gyms).length) q.plan.gyms = { ...q.plan.gyms, ...fit.gyms }; q.plan.works = { ...q.plan.works }; for (const [d, x] of Object.entries(fit.set)) { q.plan.overrides[d] = x; const w = fit.works[d]; if (w) q.plan.works[d] = w; else delete q.plan.works[d] } }); onClose() }
  return <Modal title="Fit the week around my days" onClose={onClose} foot={<Btn kind="main" disabled={!keys.length} onClick={save}>Save week</Btn>}>
    <p className="lead">Tap the days you cannot run{s.gym && ' or go to the gym'}, for work or travel. The runs move to your free days, the long run first.</p>
    {weeks.length > 1 && <Tabs label="Week" value={at} onChange={w => { setAt(w); setBusy(new Set()) }} options={weeks.map(w => [w, w === now ? 'This week' : w === addDays(now, 7) ? 'Next week' : `From ${short(w)}`])} />}
    <div className="busy">{range(at, addDays(at, 6)).map(d => { const x = plan.byDate.get(d), y = fit.set[d] ?? x, on = busy.has(d), ok = can(d), run = kmOn(runs, d)
      return <button type="button" key={d} disabled={!ok || x?.kind === 'race'} aria-pressed={on} onClick={() => flip(d)} aria-label={`${dayLong(d)}, ${on ? 'busy' : 'free'}, ${y?.km ? `${KIND_NAME[y.kind]} ${km(y.km)} km` : gymAt(d) ? PART_NAME[gymAt(d)!] : 'no run'}`}><small>{DAYS[weekday(d)]}</small><b>{Number(d.slice(8))}</b><span className={cx('bk', y?.km ? (y.kind === 'long' ? 'blue' : y.kind === 'test' ? 'yellow' : y.kind === 'race' ? 'pink' : 'green') : '', fit.set[d] && 'new')}>{run >= 0.5 ? km(run) : on ? <XCircle size={18} aria-hidden /> : y?.km ? km(y.km) : gymAt(d) ? <Barbell size={18} aria-hidden /> : '–'}</span><i>{run >= 0.5 ? 'done' : on ? 'busy' : y?.km ? (y.kind === 'long' ? 'long' : y.kind === 'test' ? 'test' : y.kind === 'race' ? 'race' : 'easy') : gymAt(d) ? 'gym' : 'rest'}</i></button> })}</div>
    <div className="field"><div><b>Make the week shorter too</b><small>A quarter less on every run that is left</small></div><Switch label="Make the week shorter too" on={less} onChange={setLess} /></div>
    {fit.moved.length + fit.gymMoved.length > 0 && <ul className="moved">{fit.gymMoved.map(m => <li key={`g${m.d}`}><span>{PART_NAME[m.part]}, gym</span><b>{DAYS_LONG[weekday(m.d)]}<ArrowRight weight="bold" size={13} />{m.to ? DAYS_LONG[weekday(m.to)] : 'left out'}</b></li>)}{fit.moved.map(m => <li key={m.d}><span>{KIND_NAME[m.kind]}, {km(m.km)} km</span><b>{DAYS_LONG[weekday(m.d)]}<ArrowRight weight="bold" size={13} />{m.to ? DAYS_LONG[weekday(m.to)] : 'left out'}</b></li>)}</ul>}
    {fit.moved.some(m => !m.to) && <p className="small muted">Runs without a free day are left out, not added elsewhere. Coaches agree that one or two missed runs do no harm, and squeezing them in can.</p>}
    <dl className="change"><div><dt>{at === now ? 'This week' : 'That week'}</dt><dd>{km(fit.before)} km<ArrowRight weight="bold" size={14} /><b>{km(fit.after)} km</b></dd></div></dl>
  </Modal>
}
