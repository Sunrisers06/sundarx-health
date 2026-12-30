import { useMemo } from 'react'
import { ArrowRight, FlagCheckered, Mountains, Timer, TrendUp } from '@phosphor-icons/react'
import type { WorkId } from '../../shared/types.ts'
import { addDays, iso, monthOf, MONTHS, range, short, weekStart } from '../../shared/dates.ts'
import { kmBetween, monthGoal } from '../../shared/plan.ts'
import { INFO, PHASES, project, type Gear, type WeekSum } from '../../shared/coach.ts'
import * as S from '../../shared/stats.ts'
import { useApp } from '../store.tsx'
import { Card, cx } from '../ui.tsx'
import { TimeChart } from '../statcharts.tsx'
import { clock, int, km } from '../format.ts'

const SPAN = ['January to March', 'April to June', 'July to September', 'October to December'], HUE = ['green', 'blue', 'coral', 'yellow'], one = (v: number) => v.toFixed(0)

/** The whole year: blocks, every week, fitness ahead and the dates that matter. */
export function Season({ sums, gear, ids, onWeek, onMonth }: { sums: WeekSum[]; gear: Gear; ids: Map<string, WorkId>; onWeek: (w: string) => void; onMonth: (m: number) => void }) {
  const { state, plan, runs, data, today } = useApp(), s = state.settings, y0 = `${s.year}-01-01`, y1 = `${s.year}-12-31`, now = weekStart(today), top = Math.max(1, ...sums.map(w => Math.max(w.km, kmBetween(runs, w.week.start, addDays(w.week.start, 6))))) * 1.05
  const ahead = useMemo(() => {
    const past = S.loadDays(data.activities, S.limits(data.activities, data.days, s.age, today), today), next = project(past, plan, ids, gear, state.plan, runs, today, y1)
    const from = today < y0 ? addDays(today, -90) : y0, seen = past.filter(d => d.d >= from), dates = [...seen, ...next].map(d => d.d), gap = (n: number) => Array<null>(n).fill(null)
    return { dates, done: [...seen.map(d => d.fitness), ...gap(next.length)], plan: [...gap(Math.max(0, seen.length - 1)), ...seen.slice(-1).map(d => d.fitness), ...next.map(d => d.fitness)], first: past.at(-1)?.fitness ?? 0, best: next.reduce((m, d) => (d.fitness > m.fitness ? d : m), next[0] ?? { d: today, fitness: 0 }) }
  }, [data, plan, ids, gear, state.plan, runs, today]) // eslint-disable-line
  const days = [...plan.byDate.values()].filter(x => x.d >= y0 && !x.paused), tests = days.filter(x => x.kind === 'test'), longest = days.filter(x => x.kind !== 'race').reduce((m, x) => (x.km > m.km ? x : m), days[0]), biggest = sums.reduce((m, w) => (w.km > m.km ? w : m), sums[0]), races = [...(state.plan.races ?? [])].sort((a, b) => a.d.localeCompare(b.d))
  const next = tests.find(x => x.d >= today)
  return <>
    <Card title={`Season ${s.year}`} className="season" side={<ul className="legend inline"><li><u className="k coral" />Run</li><li><u className="k pale" />Planned</li><li><u className="k grey" />Lighter</li></ul>}>
      <div className="sbars">{PHASES.map((p, q) => { const ws = sums.filter(w => w.phase === q); return <section key={p.name} style={{ flex: ws.length }}><div>{ws.map(w => { const did = kmBetween(runs, w.week.start, addDays(w.week.start, 6)), race = races.find(r => weekStart(r.d) === w.week.start), test = w.week.sessions.some(x => x.kind === 'test'), h = Math.max(w.km, did)
        return <button type="button" key={w.week.start} className={cx(w.week.start === now && 'now', (w.week.light || w.week.near) && 'light')} onClick={() => onWeek(w.week.start)} data-tip={`${km(w.km)} km planned${did > 0.5 ? `, ${km(did)} km run` : ''}\nWeek of ${short(w.week.start)}. Longest run ${km(w.long)} km${race ? `. ${race.name}` : test ? '. MAF test' : ''}${w.week.light ? '. Lighter week' : ''}`} aria-label={`Week of ${short(w.week.start)}, ${km(w.km)} km`}>{race ? <FlagCheckered size={13} weight="fill" /> : test ? <em /> : null}<i style={{ height: `${(h / top) * 100}%` }}><b style={{ height: `${h ? (did / h) * 100 : 0}%` }} /></i></button> })}</div><footer className={HUE[q]}>{p.name}</footer></section> })}</div>
      <p className="small muted">A small dot marks a MAF test week. Pick a week to open it.</p>
    </Card>

    <div className="two"><Card title="Fitness if you follow the plan">
      <TimeChart label="Fitness, past and planned" dates={ahead.dates} panels={[{ h: 210, zero: true, fmt: one, series: [{ name: 'Fitness, planned', hue: 'blue', v: ahead.plan, dash: true }, { name: 'Fitness', hue: 'blue', v: ahead.done }] }]} />
      <p className="small muted">From {one(ahead.first)} today to about {one(ahead.best.fitness)} around {short(ahead.best.d)}. The dashed part is an estimate and counts only planned runs, not football or walks.</p></Card>
      <Card title="Dates that matter"><ul className="dates">
        {next && <li><span className="blob yellow"><Timer size={20} /></span><button type="button" onClick={() => onWeek(weekStart(next.d))}><b>Next MAF test</b><small>{tests.length} tests in the year</small></button><time>{short(next.d)}</time></li>}
        {races.filter(r => r.d >= today).slice(0, 3).map(r => <li key={r.d}><span className="blob pink"><FlagCheckered size={20} /></span><button type="button" onClick={() => onWeek(weekStart(r.d))}><b>{r.name}</b><small>{km(r.km)} km{r.goal ? `, goal ${clock(r.goal)}` : ''}</small></button><time>{short(r.d)}</time></li>)}
        <li><span className="blob green"><TrendUp size={20} /></span><button type="button" onClick={() => onWeek(biggest.week.start)}><b>Biggest week</b><small>{km(biggest.km)} km</small></button><time>{short(biggest.week.start)}</time></li>
        <li><span className="blob blue"><Mountains size={20} /></span><button type="button" onClick={() => onWeek(weekStart(longest.d))}><b>Longest run</b><small>{km(longest.km)} km</small></button><time>{short(longest.d)}</time></li>
      </ul></Card></div>

    <div className="blocks">{PHASES.map((p, q) => { const ws = sums.filter(w => w.phase === q), sum = (f: (w: WeekSum) => number) => ws.reduce((n, w) => n + f(w), 0), live = ws.some(w => w.week.start === now), min = sum(w => w.min)
      return <Card key={p.name} className={cx('blockcard', live && 'live')}><header><span className={cx('blob', HUE[q])}><b>{q + 1}</b></span><div><h2>{p.name}: {p.aim.toLowerCase()}</h2><p>{SPAN[q]}{live ? ', you are here' : ''}</p></div></header>
        <p className="why">{p.text}</p>
        <dl className="facts2"><div><dt>Distance</dt><dd>{int(range(iso(s.year, q * 3, 1), iso(s.year, q * 3 + 3, 0)).reduce((n, d) => n + (plan.byDate.get(d)?.km ?? 0), 0))} km</dd></div><div><dt>Average week</dt><dd>{km(sum(w => w.km) / ws.length)} km</dd></div><div><dt>Longest run</dt><dd>{km(Math.max(...ws.map(w => w.long)))} km</dd></div><div><dt>Easy running</dt><dd>{Math.round((ws.reduce((n, w) => n + w.easy * w.min, 0) / Math.max(1, min)) * 100)}%</dd></div></dl>
        <p className="keys">{p.keys.map(k => <span className="tag" key={k}>{INFO[k].name}</span>)}</p>
        <p className="aid"><ArrowRight size={18} weight="bold" /><span><b>It works when</b> {p.sign[0].toLowerCase() + p.sign.slice(1)}.</span></p>
        <div className="mrow">{[0, 1, 2].map(i => q * 3 + i).map(i => { const goal = state.bank?.goals[i] ?? monthGoal(plan, s, i, state.plan.rate), did = kmBetween(runs, iso(s.year, i, 1), iso(s.year, i + 1, 0)); return <button type="button" key={i} onClick={() => onMonth(i)} className={cx(today >= y0 && today <= y1 && monthOf(today) === i && 'now')}><b>{MONTHS[i]}</b><small>{did > 0 ? `${km(did)} of ` : ''}{goal} km</small></button> })}</div>
        <details><summary>All {ws.length} weeks</summary><table className="weeks"><thead><tr><th>Week</th><th>Distance</th><th>Longest</th><th>Load</th><th>Key session</th></tr></thead><tbody>{ws.map(w => <tr key={w.week.start} className={cx(w.week.start === now && 'now', w.week.light && 'light')}><th><button type="button" className="link" onClick={() => onWeek(w.week.start)}>{short(w.week.start)}</button></th><td>{km(w.km)} km</td><td>{km(w.long)} km</td><td>{int(w.load)}</td><td>{w.week.near === 'race' ? 'Race' : w.week.light && w.key !== 'test' ? 'Lighter week' : w.key ? INFO[w.key].name : '—'}</td></tr>)}</tbody></table></details>
      </Card> })}</div>
  </>
}
