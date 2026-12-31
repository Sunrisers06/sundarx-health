import { useMemo, useState } from 'react'
import { ArrowRight, ArrowsClockwise, Eye, Gift, Mountains, XCircle } from '@phosphor-icons/react'
import type { PlanEdits } from '../shared/types.ts'
import { addDays, DAYS, DAYS_LONG, monthOf, range, short, weekday, weekStart } from '../shared/dates.ts'
import { BIG_STEPS, buildPlan, freeze, KIND_NAME, kmOn, longestRecent, outlook, type Plan } from '../shared/plan.ts'
import { fitWeek, isOpen, SURPRISES, surpriseOn } from '../shared/surprise.ts'
import { useApp } from './store.tsx'
import { Btn, Card, cx, Modal, Switch, Tabs } from './ui.tsx'
import { int, km } from './format.ts'
import { dayLong } from './pages/shared.tsx'
import './planmore.css'

type Big = NonNullable<PlanEdits['big']>
const EVERY: [string, string][] = [['1', 'Every week'], ['2', 'Every 2 weeks'], ['4', 'Once a month']]
const far = (k: number) => (k > 21 ? '21 km' : `${k} km`)
const longs = (p: Plan, from: string) => [...p.byDate.values()].filter(x => x.kind === 'long' && x.d >= from && x.km > 0 && !x.paused && !x.pre).sort((a, b) => a.d.localeCompare(b.d))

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
  const fit = useMemo(() => fitWeek(plan, state.plan, at, busy, today, d => kmOn(runs, d) >= 0.5, less), [plan, state.plan, at, busy, today, runs, less]), keys = Object.keys(fit.set)
  const flip = (d: string) => setBusy(b => { const n = new Set(b); if (n.has(d)) n.delete(d); else n.add(d); return n })
  const save = () => { update(`${at === now ? 'This week' : `The week of ${short(at)}`} is changed`, q => { q.plan.works = { ...q.plan.works }; for (const [d, x] of Object.entries(fit.set)) { q.plan.overrides[d] = x; const w = fit.works[d]; if (w) q.plan.works[d] = w; else delete q.plan.works[d] } }); onClose() }
  return <Modal title="Fit the week around my days" onClose={onClose} foot={<Btn kind="main" disabled={!keys.length} onClick={save}>Save week</Btn>}>
    <p className="lead">Tap the days you cannot run, for work or travel. The runs move to your free days, the long run first.</p>
    {weeks.length > 1 && <Tabs label="Week" value={at} onChange={w => { setAt(w); setBusy(new Set()) }} options={weeks.map(w => [w, w === now ? 'This week' : w === addDays(now, 7) ? 'Next week' : `From ${short(w)}`])} />}
    <div className="busy">{range(at, addDays(at, 6)).map(d => { const x = plan.byDate.get(d), y = fit.set[d] ?? x, on = busy.has(d), ok = can(d), run = kmOn(runs, d)
      return <button type="button" key={d} disabled={!ok || x?.kind === 'race'} aria-pressed={on} onClick={() => flip(d)} aria-label={`${dayLong(d)}, ${on ? 'busy' : 'free'}, ${y?.km ? `${KIND_NAME[y.kind]} ${km(y.km)} km` : 'no run'}`}><small>{DAYS[weekday(d)]}</small><b>{Number(d.slice(8))}</b><span className={cx('bk', y?.km ? (y.kind === 'long' ? 'blue' : y.kind === 'test' ? 'yellow' : y.kind === 'race' ? 'pink' : 'green') : '', fit.set[d] && 'new')}>{run >= 0.5 ? km(run) : on ? <XCircle size={18} aria-hidden /> : y?.km ? km(y.km) : '–'}</span><i>{run >= 0.5 ? 'done' : on ? 'busy' : y?.km ? (y.kind === 'long' ? 'long' : y.kind === 'test' ? 'test' : y.kind === 'race' ? 'race' : 'easy') : 'rest'}</i></button> })}</div>
    <div className="field"><div><b>Make the week shorter too</b><small>A quarter less on every run that is left</small></div><Switch label="Make the week shorter too" on={less} onChange={setLess} /></div>
    {fit.moved.length > 0 && <ul className="moved">{fit.moved.map(m => <li key={m.d}><span>{KIND_NAME[m.kind]}, {km(m.km)} km</span><b>{DAYS_LONG[weekday(m.d)]}<ArrowRight weight="bold" size={13} />{m.to ? DAYS_LONG[weekday(m.to)] : 'left out'}</b></li>)}</ul>}
    {fit.moved.some(m => !m.to) && <p className="small muted">Runs without a free day are left out, not added elsewhere. Coaches agree that one or two missed runs do no harm, and squeezing them in can.</p>}
    <dl className="change"><div><dt>{at === now ? 'This week' : 'That week'}</dt><dd>{km(fit.before)} km<ArrowRight weight="bold" size={14} /><b>{km(fit.after)} km</b></dd></div></dl>
  </Modal>
}
