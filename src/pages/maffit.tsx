import { useMemo, useState } from 'react'
import { ArrowRight, CaretDown, CheckCircle } from '@phosphor-icons/react'
import type { WorkId } from '../../shared/types.ts'
import { addDays, DAYS, MONTHS, short, weekday } from '../../shared/dates.ts'
import * as F from '../../shared/fitness.ts'
import * as V from '../../shared/mafview.ts'
import { adjustmentEvidence } from '../../shared/maf.ts'
import { statusOf } from '../../shared/plan.ts'
import { INFO, workout } from '../../shared/coach.ts'
import { useApp } from '../store.tsx'
import { useCoach } from '../coach.tsx'
import { Btn, Card, cx, Tabs } from '../ui.tsx'
import { Spark } from '../charts.tsx'
import { int, km, pace } from '../format.ts'
import { go } from '../shell.tsx'
import { TimeChart, type Panel } from '../statcharts.tsx'
import { Scores, useBody } from '../scores.tsx'
import { KIND_HUE } from './shared.tsx'

const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1), hours = (v: number) => { const m = Math.round(v * 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` }
const FMT: Record<F.Unit, [(v: number) => string, string]> = { pace: [pace, '/km'], ml: [one, ''], pct: [v => `${one(v)}%`, ''], min: [int, 'min'], bpm: [int, 'bpm'], ms: [int, 'ms'], hours: [hours, ''], score: [int, ''], spm: [int, 'spm'], m: [v => v.toFixed(2), 'm'], c: [int, '°C'], kg: [one, 'kg'], load: [int, ''] }
const say = (u: F.Unit, v: number | null) => v == null ? '—' : FMT[u][0](v)
const GROUPS: [F.Group, string, Record<'better' | 'same' | 'worse' | 'unknown', string>][] = [
  ['engine', 'Engine', { better: 'getting stronger', same: 'holding', worse: 'getting weaker', unknown: 'too little data' }], ['training', 'Training', { better: 'more than before', same: 'as before', worse: 'less than before', unknown: 'too little data' }],
  ['body', 'Body', { better: 'recovering better', same: 'as usual', worse: 'under strain', unknown: 'too little data' }], ['extra', 'Good to know', { better: '', same: '', worse: '', unknown: '' }]]
const STATE = { better: 'Better', same: 'Same', worse: 'Worse', unknown: 'Too little data', info: '' }, TONE = { better: 'good', same: '', worse: 'over', unknown: '', info: '' }
const PROOF: Record<F.Proof, string> = { good: 'Well supported by research', some: 'Some research behind it', rule: 'A rule of thumb', info: 'For information' }
const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`

/* ---- fitness ---- */
/** Every number the watch can support, against the eight weeks before and a year ago. Worked out in shared/fitness.ts. */
export function Fitness() {
  const { v, b } = useBody(), ms = useMemo(() => F.metricsOf(v, b), [v, b]), scores = useMemo(() => F.scoresOf(v, b), [v, b]), [open, setOpen] = useState<F.MetricId | null>('pace')
  const past = useMemo(() => new Map(ms.map(m => [m.id, F.historyOf(m.id, v, b)])), [ms, v, b]), parts = scores[0].parts ?? []
  return <>
    <Card title="Your scores" className="s7 fill" side={<span className="muted small">past 4 weeks</span>}><Scores list={scores} /></Card>
    <Card title="What makes the fitness score" className="s5 fill">{scores[0].value == null ? <div className="empty small"><p>Needs runs in the past four weeks.</p></div> : <ul className="fitpt">{parts.map(p => <li key={p.name}><p><b>{p.name}</b><span><b>{Math.round(p.got)}</b> of {p.max}</span></p><div className="bar"><i style={{ width: `${(p.got / p.max) * 100}%`, background: `var(--${p.name === 'Sleep' ? 'pink' : p.name === 'Training' ? 'coral' : 'blue'}-mark)` }} /></div></li>)}</ul>}
      <p className="stnote">Training is runs a week, aerobic minutes and time under the ceiling against your goals. This is this app’s own score, not Garmin’s.</p></Card>
    <Card title="All your numbers" side={<span className="muted small">tap a line to see its history</span>}><div className="fitm"><div className="fith" aria-hidden><span /><span>13 months</span><span>Past 4 weeks</span><span>8 weeks before</span><span>A year ago</span><span /></div>
      {GROUPS.map(([g, name, words]) => { const xs = ms.filter(m => m.group === g); if (!xs.length) return null; const st = F.groupOf(ms, g)
        return <section key={g}><h3>{name}{words[st.state] && <small className={TONE[st.state]}>{words[st.state]}</small>}</h3>{xs.map(m => <Line key={m.id} m={m} past={past.get(m.id)!} open={open === m.id} onOpen={() => setOpen(open === m.id ? null : m.id)} />)}</section> })}</div></Card>
  </>
}
function Line({ m, past, open, onOpen }: { m: F.Metric; past: { m: string; v: number | null }[]; open: boolean; onOpen: () => void }) {
  const u = FMT[m.unit][1], last = past.slice(-13).map(x => (x.v == null ? null : m.id === 'pace' ? -x.v : x.v))
  return <div className={cx('fitl', open && 'open')}><button type="button" aria-expanded={open} onClick={onOpen}><span className="fitn"><b>{m.name}</b>{m.est ? <small>estimate</small> : ['sleep', 'hrv'].includes(m.id) && m.now != null && m.n < 20 && <small>{m.n} nights</small>}</span><Spark values={last} hue={m.group === 'engine' ? 'blue' : m.group === 'training' ? 'coral' : m.group === 'body' ? 'aqua' : 'green'} />
    <span className="fitv"><b>{say(m.unit, m.now)}</b>{m.now != null && u && <small>{u}</small>}</span><span className="fitv old"><i>before </i>{say(m.unit, m.before)}</span><span className="fitv old"><i>year ago </i>{say(m.unit, m.year)}</span><span className="fits">{STATE[m.state] && <span className={cx('tag', TONE[m.state])}>{STATE[m.state]}</span>}<CaretDown weight="bold" size={14} /></span></button>
    {open && <Detail m={m} past={past} />}</div>
}
function Detail({ m, past }: { m: F.Metric; past: { m: string; v: number | null }[] }) {
  const [span, setSpan] = useState<'1' | 'all'>('1'), xs = span === '1' ? past.slice(-13) : past, f = (x: number) => `${say(m.unit, x)}${FMT[m.unit][1] ? ` ${FMT[m.unit][1]}` : ''}`
  const panels = useMemo<Panel[]>(() => [{ h: 210, fmt: x => say(m.unit, x), ...(m.id === 'pace' ? { pace: true, invert: true } : {}), ...(m.id === 'drift' ? { refs: [{ v: V.DRIFT_OK, text: 'goal' }] } : m.id === 'over' ? { refs: [{ v: 10, text: 'goal' }] } : m.id === 'sleep' ? { refs: [{ v: 7, text: '7 hours' }] } : {}), series: [{ name: m.name, hue: 'blue', v: xs.map(x => x.v), gap: 3, fmt: f }] }], [xs, m]) // eslint-disable-line
  return <div className="fitd"><div className="fitd-t"><p>{m.why}</p>{m.act && m.state === 'worse' && <p><b>What helps:</b> {m.act}</p>}<p className="muted small">{PROOF[m.proof]}</p></div>
    <div>{xs.filter(x => x.v != null).length > 1 ? <TimeChart dates={xs.map(x => `${x.m}-01`)} panels={panels} when={monthName} label={`${m.name} by month`} /> : <div className="empty small"><p>Too little history for a line.</p></div>}{past.length > 13 && <div className="row end"><Tabs label="Period" value={span} onChange={setSpan} options={[['1', '1 year'], ['all', 'All']]} /></div>}</div></div>
}

/* ---- the next four weeks ---- */
const SOURCES: [string, string, string][] = [
  ['Four runs a week or more, and 5 beats off when training was not regular', 'Maffetone, 180 formula', 'https://philmaffetone.com/180-formula/'],
  ['No faster running until the MAF tests improve', 'Maffetone, the method', 'https://philmaffetone.com/method/process'],
  ['No run more than 10% longer than your longest in 30 days: longer jumps came with more injuries among 5,205 runners', 'British Journal of Sports Medicine, 2025', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110'],
  ['A lighter week when HRV and resting heart rate get worse: training that followed such signs gave fewer weak results', 'Study of recreational runners, 2022', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9473708'],
  ['What is not proven: that the 180 formula finds the best heart rate for you. Its authors say this still has to be tested', 'Maffetone and Laursen, 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7142223']]
interface Cell { d: string; km: number; id: WorkId; kind: keyof typeof KIND_HUE; keep?: boolean; st?: string }
export function Next() {
  const { state, runs, today, plan, update, ceil } = useApp(), { v, b } = useBody(), { gear, ids } = useCoach(), block = state.plan.block, own = !!state.plan.rhythm || !!state.plan.climb, live = !!block && today <= block.to
  const ms = useMemo(() => F.metricsOf(v, b), [v, b]), cs = useMemo(() => V.checks(v), [v]), ev = useMemo(() => adjustmentEvidence(runs, today), [runs, today]), advice = useMemo(() => F.adviceOf(v, ms, cs, ev.suggests, ev.steady, own), [v, ms, cs, ev])
  const next = useMemo(() => (live ? null : F.nextBlock(v, F.strained(ms), state.plan.overrides, !!state.plan.big, own)), [live, v, ms, state.plan])
  const weeks: { start: string; light: boolean; cells: Cell[]; was?: { km: number; runs: number } }[] = live
    ? [0, 1, 2, 3].map(i => addDays(block.from, 7 * i)).map(start => ({ start, light: !!plan.weeks.find(w => w.start === start)?.light, cells: [0, 1, 2, 3, 4, 5, 6].map(j => { const d = addDays(start, j), x = plan.byDate.get(d); return { d, km: x && !x.paused ? x.km : 0, id: ids.get(d) ?? 'off', kind: x?.kind ?? 'off', st: x && statusOf(x, runs, today) } }) }))
    : (next?.weeks ?? []).map(w => ({ start: w.start, light: w.light, was: w.was, cells: w.days.map(x => ({ d: x.d, km: x.km, kind: x.kind, keep: x.keep, id: x.work ?? (x.keep ? ids.get(x.d) ?? 'off' : x.kind === 'long' ? 'long' : x.km ? 'easy' : 'off') })) }))
  // The same pace the overview names for the middle of the band, and slower at the lower end of the main part.
  const mid = useMemo(() => V.estPace(V.between(runs, addDays(today, -84), today), ceil, v.rest) ?? gear.pace, [runs, today, ceil, v.rest, gear.pace]), five = (x: number) => pace(Math.round(x / 5) * 5), slow = mid * ((ceil - 5 - v.rest) / (ceil - 13 - v.rest)) ** 0.6
  const work = (c: Cell) => workout(c.id, c.km, gear), base = (cells: Cell[]) => cells.filter(c => c.km).reduce((n, c) => n + work(c).steps.filter(s => s.part === 'main' || s.part === 'easy').reduce((a, s) => a + s.min, 0), 0)
  const use = () => next && update('The next four weeks are in your plan', q => {
    const days = next.weeks.flatMap(w => w.days).filter(x => !x.keep)
    for (const x of days) { q.plan.overrides[x.d] = { kind: x.kind, km: x.km }; const w = { ...q.plan.works }; if (x.work) w[x.d] = x.work; else delete w[x.d]; q.plan.works = w }
    q.plan.block = { from: next.from, to: next.to, days: days.map(x => x.d) }
  })
  const back = () => update('Your earlier plan is back', q => { for (const d of q.plan.block?.days ?? []) if (d >= today) { delete q.plan.overrides[d]; if (q.plan.works) delete q.plan.works[d] } delete q.plan.block })
  const done = live ? weeks.flatMap(w => w.cells).filter(c => c.km && c.d < today) : [], kept = done.filter(c => c.st === 'done' || c.st === 'partial').length
  return <>
    <Card title="What I would change" side={<span className="muted small">from your own data</span>}>{advice.length ? <ol className="fita">{advice.map(a => <li key={a.id}><div><b>{a.title}</b><p>{a.fact}</p><p className="ink">{a.act}</p>{a.to && <button type="button" className="link" onClick={() => go(a.to!)}>Open Settings<ArrowRight weight="bold" size={13} /></button>}</div></li>)}</ol> : <div className="empty small"><p>Everything is in place. Keep going like this.</p></div>}</Card>
    {weeks.length ? <Card title={live ? 'Your four weeks' : `Your next four weeks, from ${short(weeks[0].start)}`} side={live ? <span className="tag good"><CheckCircle size={15} weight="fill" /> In your plan</span> : undefined}>
      <p className="fitp">{live ? done.length ? `${kept} of ${done.length} runs done so far.` : 'Starts soon. Every run is also on your Plan page, with its steps.' : state.plan.climb ? 'These weeks come from your one plan. A full week is at most 10% bigger than the last full one.' : state.plan.rhythm ? 'These are the distances you chose on the Plan page. The first weeks have more recovery runs, because the past month was lighter.' : `You ran ${km(next!.level.past)} km a week in the past four weeks, and ${km(next!.level.top)} km in your fullest four of the past three months. ${next!.less >= 1 ? 'So this starts lower than your current plan. ' : ''}${next!.weeks[0].runs < next!.weeks[0].was.runs ? 'It has fewer, longer runs, because a very short run is mostly warm-up.' : ''}${next!.tired ? ' The first week is extra light because your body signals are worse than usual.' : ''}`}</p>
      <div className="stscroll" tabIndex={0} aria-label="Four weeks, scrolls sideways"><table className="fitw"><thead><tr><th />{weeks[0].cells.map(c => <th key={c.d}>{DAYS[weekday(c.d)]}</th>)}<th>Week</th>{!live && <th>Plan now</th>}</tr></thead><tbody>{weeks.map(w => { const xs = w.cells.filter(c => c.km); return <tr key={w.start}><th>{short(w.start)}{w.light && <small>lighter</small>}</th>
        {w.cells.map(c => <td key={c.d}>{c.km ? <span className={cx('fitc', KIND_HUE[c.kind], c.st)} data-tip={`${short(c.d)}, ${INFO[c.id].name}\n${km(c.km)} km, about ${work(c).min} minutes${c.keep ? '. Stays as in your plan' : ''}${c.st === 'done' ? '. Done' : c.st === 'missed' ? '. Missed' : ''}`} tabIndex={0}><b>{km(c.km)}</b><small>{c.kind === 'long' ? 'long' : c.kind === 'test' ? 'test' : c.kind === 'race' ? 'race' : c.id === 'recovery' ? 'very easy' : 'easy'}</small></span> : <span className="fitc none">–</span>}</td>)}
        <td className="sumc"><b>{km(xs.reduce((n, c) => n + c.km, 0))}<i> km</i></b><small>{xs.length} runs, {int(base(w.cells))} min aerobic</small></td>{w.was && <td className="sumc old">{km(w.was.km)} km<small>{w.was.runs} runs</small></td>}</tr> })}</tbody></table></div>
      <div className="row">{live ? <><Btn kind="main" onClick={() => go('plan')}>Open plan<ArrowRight weight="bold" size={15} /></Btn><Btn onClick={back}>Go back to the earlier plan</Btn></> : own ? <><Btn kind="main" onClick={() => go('plan')}>Open plan<ArrowRight weight="bold" size={15} /></Btn><Btn onClick={() => go('plan', 'set')}>Change plan</Btn></> : <><Btn kind="main" onClick={use}>Use this in my plan</Btn><Btn onClick={() => go('plan', 'set')}>Longer runs or surprises</Btn><span className="muted small">{next!.less >= 1 ? `${km(next!.less)} km less than your plan has now. ` : ''}You can undo it at any time.</span></>}</div></Card>
      : <Card title="Your next four weeks"><div className="empty small"><p>A race or the end of the year falls into the next four weeks, so your plan stays as it is.</p></div></Card>}
    <Card title="How to run each one" className="s5 fill"><ul className="fith3"><li><b>{ceil - 33}–{ceil - 18}<small>bpm</small></b><span>First 10 minutes. Walk or jog very slowly.</span></li><li><b>{ceil - 13}–{ceil - 5}<small>bpm</small></b><span>Main part, about {five(mid)} to {five(slow)} /km. It leaves room for hills and heat.</span></li><li><b>{ceil - 3}<small>bpm</small></b><span>Set your watch alert here. When it beeps, walk for a minute.</span></li><li><b>{ceil - V.AERO}<small>bpm</small></b><span>Going down to here is fine on tired or hot days.</span></li></ul></Card>
    <Card title="Why it looks like this" className="s7 fill"><ul className="fitsrc">{SOURCES.map(([what, who, url]) => <li key={url}><span>{what}.</span><a href={url} target="_blank" rel="noreferrer">{who}</a></li>)}</ul><p className="stnote">The size of the first week, the 10% steps and the lighter fourth week are this app’s own choices. This is not medical advice. With pain, illness or heart medicine, ask a doctor first.</p></Card>
  </>
}
