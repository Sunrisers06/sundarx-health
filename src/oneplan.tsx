import { useMemo, useState } from 'react'
import { ArrowRight, Barbell, Bed, Mountains, Path, Strategy, WarningCircle } from '@phosphor-icons/react'
import { addDays, DAYS, DAYS_LONG, MONTHS, monthOf, short, weekStart } from '../shared/dates.ts'
import { buildPlan, kmBetween, outlook, type Plan } from '../shared/plan.ts'
import { settle } from '../shared/settle.ts'
import { bestMix, gymDay, mix, mixOf, moveRole, setPlan, STAGES, type Mix } from '../shared/gym.ts'
import type { AppState } from '../shared/types.ts'
import { useApp } from './store.tsx'
import { Btn, Card, cx, Stepper, Switch } from './ui.tsx'
import { int, km } from './format.ts'
import './gym.css'

const WEEK = [1, 2, 3, 4, 5, 6, 0], HUE = ['l1', 'l2', 'l3', 'l4']
/** Monday to Sunday with what each day is for. */
export function WeekRow({ m, gym = true }: { m: Mix; gym?: boolean }) {
  return <ol className="gweek">{WEEK.map(d => { const [n, hue, I] = gym && d === m.lower ? ['Lower body', 'yellow', Barbell] as const : gym && d === m.upper ? ['Upper body', 'yellow', Barbell] as const : [m.rest, m.lower, m.upper].includes(d) ? ['Full rest', 'aqua', Bed] as const : d === m.long ? ['Long run', 'blue', Mountains] as const : ['Run', 'green', Path] as const
    return <li key={d} className={hue}><small>{DAYS[d]}</small><I size={22} /><b>{n}</b></li> })}</ol>
}
/** The biggest step from one full week to the next, in percent. Lighter weeks and weeks cut by New Year do not count. */
export function biggestStep(plan: Plan, from: string) {
  const ws = plan.weeks.filter((w, i) => i > 0 && !w.light && !w.near && w.start > from), out = ws.slice(1).map((w, i) => (w.km / Math.max(1, ws[i].km) - 1) * 100)
  return Math.max(0, ...out)
}
/** Every week of the year: running above, the step of your gym program below. */
export function YearChart({ plan, state, onWeek }: { plan: Plan; state: AppState; onWeek?: (w: string) => void }) {
  const { runs, today } = useApp(), now = weekStart(today)
  const ws = useMemo(() => plan.weeks.map(w => { const g = w.sessions.map(x => gymDay(plan, state, x.d, today)).filter(x => x != null); return { w, did: kmBetween(runs, w.start, addDays(w.start, 6)), stage: g.length ? Math.max(...g.map(x => x.stage)) : null, sets: g.length ? Math.max(...g.map(x => x.sets)) : 0, n: g.length } }), [plan, state, runs, today])
  const top = Math.max(1, ...ws.map(x => Math.max(x.w.km, x.w.start < now ? x.did : 0))) * 1.04, rows: { stage: number | null; n: number }[] = []
  for (const x of ws) { const last = rows.at(-1); if (last && last.stage === x.stage) last.n++; else rows.push({ stage: x.stage, n: 1 }) }
  let before = 0
  return <div className="yplan"><div className="yp-b">{ws.map(({ w, did, sets, n, stage }) => { const step = !w.light && before ? Math.round((w.km / before - 1) * 100) : null; if (!w.light && !w.near) before = w.km; const past = w.start < now
      return <button type="button" key={w.start} disabled={!onWeek} onClick={() => onWeek?.(w.start)} className={cx(w.start === now && 'now', (w.light || w.near) && 'light', past && 'past')} aria-label={`Week of ${short(w.start)}, ${km(w.km)} km`} data-tip={`${km(w.km)} km${w.light ? ', lighter week' : step != null && w.start !== plan.weeks[0].start && step !== 0 ? `, ${step > 0 ? '+' : '−'}${Math.abs(step)}% on the last full week` : ''}\nWeek of ${short(w.start)}${past ? `. Run: ${km(did)} km` : ''}${n ? `. ${n} ${n === 1 ? 'workout' : 'workouts'}, ${sets} sets, ${STAGES[stage!].name.toLowerCase()}` : ''}`}><i style={{ height: `${((past ? did : w.km) / top) * 100}%` }} /></button> })}</div>
    {rows.some(r => r.stage != null) && <div className="yp-s" aria-label="Gym program">{rows.map((r, i) => <span key={i} style={{ flex: r.n }} className={cx(r.stage == null ? 'none' : HUE[r.stage], r.n < 7 && 'tight')}>{r.stage != null && r.n > 3 && <><Barbell size={14} />{STAGES[r.stage].short}</>}</span>)}</div>}
    <div className="yp-m">{MONTHS.map((m, i) => <span key={m} style={{ flex: plan.weeks.filter(w => { const d = addDays(w.start, 3); return d.slice(0, 4) === String(state.settings.year) && monthOf(d) === i }).length }}>{m}</span>)}</div></div>
}

/** One place for runs, gym and rest: the year target, the week, and what it becomes. */
export function OnePlan({ onWeek }: { onWeek: (w: string) => void }) {
  const { state, plan, runs, today, ctx, update } = useApp(), s = state.settings, on = !!state.plan.climb, old = mixOf({ ...s, gym: true }), [goal, setGoal] = useState(on ? s.yearTarget : 1200), [own, setOwn] = useState<Mix | null>(null)
  const m = own ?? (on && old ? old : bestMix(s.longDay)), best = bestMix(m.long), same = on && !!old && goal === s.yearTarget && JSON.stringify(old) === JSON.stringify(m)
  // Gym you switched off stays off when you change the target or the days.
  const put = (a: AppState) => { setPlan(a, plan, m, goal, runs, today); if (on && !s.gym) a.settings.gym = false }
  const trial = useMemo(() => { if (same) return { p: plan, a: state }; const n = structuredClone(state); put(n); const a = settle(ctx, n); return { p: buildPlan(a.settings, a.plan, runs, today), a } }, [goal, m.lower, m.upper, m.rest, m.long, state, plan, runs, today]) // eslint-disable-line
  const ahead = trial.p.weeks.filter(w => addDays(w.start, 6) >= today), full = ahead.filter(w => w.start > today && !w.light && !w.near), all = [...trial.p.byDate.values()].filter(x => x.d >= today), year = outlook(trial.p, trial.a.settings, trial.a.plan, runs, today).forecast, gyms = all.filter(x => gymDay(trial.p, trial.a, x.d, today)).length, mine = Object.keys(state.plan.overrides).filter(d => d >= today).length
  const fit = JSON.stringify(best) === JSON.stringify(m), chips = (label: string, now: number, no: (d: number) => boolean, put: (d: number) => Mix) => <div className="field col"><b>{label}</b><div className="chips days">{WEEK.map(d => <button type="button" key={d} disabled={no(d) && d !== now} aria-pressed={d === now} aria-label={DAYS_LONG[d]} onClick={() => d !== now && setOwn(put(d))}>{DAYS[d]}</button>)}</div></div>
  return <Card title="One plan: runs, gym and rest" icon={<Strategy />} className="pmwide oneplan" side={on && <span className="tag good">On</span>}>
    <div className="op-top"><div><b>Distance in {s.year}</b><small>Your runs grow to it by at most 10% a week</small></div><div className="chips">{[1000, 1200, 1400].map(k => <button type="button" key={k} aria-pressed={goal === k} onClick={() => setGoal(k)}>{int(k)} km</button>)}</div><Stepper label="year target" value={goal} onChange={setGoal} step={50} min={200} max={4000} unit="km" /></div>
    <WeekRow m={m} gym={!on || s.gym} />
    <YearChart plan={trial.p} state={trial.a} onWeek={same ? onWeek : undefined} />
    <dl className="opfacts"><div><dt>First full week</dt><dd>{km(ahead.find(w => w.start > today)?.km ?? 0)} km</dd></div><div><dt>Biggest week</dt><dd>{km(Math.max(0, ...ahead.map(w => w.km)))} km</dd></div><div><dt>Longest run</dt><dd>{km(Math.max(0, ...all.map(x => x.km)))} km</dd></div><div><dt>Biggest step</dt><dd>+{Math.round(biggestStep(trial.p, today))}%</dd></div><div><dt>Workouts</dt><dd>{gyms}</dd></div><div><dt>You reach</dt><dd>{int(year)} km</dd></div></dl>
    {year < goal - 5 && full.length > 0 && <p className="warnline"><WarningCircle />With steps of at most 10% you reach about {int(year)} km. A higher target would need bigger jumps.</p>}
    <details className="pmwhy"><summary>Change the days</summary><div className="groles">{chips('Lower body', m.lower, d => d === m.long || d === (m.long + 6) % 7, d => moveRole(m, 'lower', d))}{chips('Upper body', m.upper, d => d === m.long, d => moveRole(m, 'upper', d))}{chips('Full rest', m.rest, d => d === m.long, d => moveRole(m, 'rest', d))}{chips('Long run', m.long, () => false, d => (d === m.rest ? bestMix(d) : mix(m.rest, d)))}</div>
      <p className="small muted">{fit ? 'This order fits best: no run follows leg training or the long run, so your legs always get a day to recover.' : <>The order that fits best has no run after leg training or the long run. <button type="button" className="link" onClick={() => setOwn(best)}>Use it</button></>}</p>
      {on && <div className="field"><div><b>Gym in the week</b><small>Off turns the gym days into days off</small></div><Switch label="Gym in the week" on={s.gym} onChange={v => update(v ? 'Gym is back in your week' : 'Gym is off. Its days are days off now', a => { a.settings.gym = v })} /></div>}
      <div className="field"><div><b>Stretches after the long run</b><small>A few minutes of mobility</small></div><Switch label="Stretches after the long run" on={s.extras !== false} onChange={v => update(v ? 'Stretches are on' : 'Stretches are off', a => { a.settings.extras = v })} /></div></details>
    <div className="row end">{on && mine > 0 && <Btn onClick={() => update('Your day changes were cleared', q => { for (const d of Object.keys(q.plan.overrides)) if (d >= today) delete q.plan.overrides[d]; q.plan.gyms = {} })}>Clear {mine} day {mine === 1 ? 'change' : 'changes'}</Btn>}<Btn kind="main" disabled={same} onClick={() => { update(`Runs, gym and rest are in one plan to ${int(goal)} km`, put); setOwn(null) }}>{on ? 'Save change' : 'Put it in my plan'}<ArrowRight weight="bold" size={15} /></Btn></div>
    <details className="pmwhy"><summary>Why like this</summary>
      <p><b>10% steps.</b> A full week is at most 10% bigger than the last one, and every fourth week is about a fifth lighter. No run is more than 10% longer than your longest of the past 30 days: in a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110" target="_blank" rel="noreferrer">study of 5,205 runners</a>, bigger jumps in one run came with more injuries, but the change from week to week showed no link. So the weekly 10% is a careful habit, and the limit on a single run matters more.</p>
      <p><b>No run after leg day.</b> In men new to lifting, <a href="https://link.springer.com/article/10.1186/s40798-019-0195-y" target="_blank" rel="noreferrer">the same easy run cost more energy for up to 48 hours</a> after a first strength session. So a full rest day follows it.</p>
      <p><b>Hip and trunk work in every workout.</b> In a <a href="https://pubmed.ncbi.nlm.nih.gov/38724071/" target="_blank" rel="noreferrer">trial with new runners</a>, a group with hip and core exercises had 39% fewer overuse injuries at any time than a group that stretched. Ankle and foot exercises did not help there.</p>
      <p><b>Heavy later.</b> <a href="https://link.springer.com/article/10.1007/s40279-023-01978-y" target="_blank" rel="noreferrer">Studies with runners</a> found a small gain in running economy from heavy weights, and none from medium ones. The gain was clearest in fast runners. You get to heavy weights after about four months of learning the moves.</p>
      <p>The size of the lighter weeks, the number of sets and the order of the days are this app’s own choices.</p></details></Card>
}
