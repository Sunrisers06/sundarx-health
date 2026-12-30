import { useMemo, useState } from 'react'
import { ArrowBendDownRight, PencilSimple, Smiley, SmileySad } from '@phosphor-icons/react'
import type { Activity, Feel, Stream } from '../shared/types.ts'
import { diffDays } from '../shared/dates.ts'
import { BAND, dateOf } from '../shared/maf.ts'
import { effortWord, LEVELS, nextTime, overs, scoreOf, spotName, SPOTS } from '../shared/score.ts'
import { useApp } from './store.tsx'
import { useCoach } from './coach.tsx'
import { useTracks } from './tracks.ts'
import { Btn, Card } from './ui.tsx'

/** The run from start to end in slices, coloured by where the heart rate was. */
function Strip({ s, ceil }: { s: Stream; ceil: number }) {
  const parts = useMemo(() => {
    const end = s.t.at(-1) ?? 0, n = 56, xs = Array.from({ length: n }, () => ({ sum: 0, n: 0 }))
    s.hr.forEach((h, i) => { if (h != null) { const x = xs[Math.min(n - 1, Math.floor((s.t[i] / (end || 1)) * n))]; x.sum += h; x.n++ } })
    return xs.map(x => (x.n ? x.sum / x.n : null))
  }, [s])
  const all = Math.round((s.t.at(-1) ?? 0) / 60)
  return <div className="strip"><div aria-hidden="true">{parts.map((v, i) => <i key={i} className={v == null ? 'none' : v > ceil ? 'over' : v >= ceil - BAND ? 'in' : 'low'} />)}</div><p><span>start</span><span>{all} min</span></p>
    <ul className="legend inline"><li><u className="k low" />Below {ceil - BAND}</li><li><u className="k blue" />{ceil - BAND}–{ceil}</li><li><u className="k coral" />Over {ceil}</li></ul></div>
}
/** How close a run came to what the day asked for. */
export function ScoreCard({ a }: { a: Activity }) {
  const { state, plan, runs, ceil } = useApp(), { gear, ids } = useCoach(), one = useMemo(() => [a], [a]), st = useTracks(one).get(a.id)
  const sc = useMemo(() => scoreOf(a, { s: state.settings, plan, edits: state.plan, ids, gear, runs }), [a, state, plan, ids, gear, runs]), xs = useMemo(() => (st ? overs(st, ceil) : []), [st, ceil])
  if (!sc) return null
  const r = 46, c = 2 * Math.PI * r, tip = nextTime(sc, xs, gear)
  return <Card title="Run score" className="score" side={<span className="muted small">{sc.planned ? 'against your plan' : 'heart rate only, no plan that day'}</span>}>
    <div className="score-b"><div className="dial" role="img" aria-label={`Run score ${sc.total} of 100, ${sc.word}`} style={{ ['--c' as string]: `var(--${sc.hue}-mark)` }}><svg viewBox="0 0 108 108"><circle cx="54" cy="54" r={r} /><circle cx="54" cy="54" r={r} className="on" strokeDasharray={`${(sc.total / 100) * c} ${c}`} transform="rotate(-90 54 54)" /></svg><p><b>{sc.total}</b><span>{sc.word}</span></p></div>
      <ul className="parts">{sc.parts.map(p => <li key={p.id}><p><b>{p.name}</b><span>{p.text}</span></p><div className="bar"><i style={{ width: `${(p.got / p.max) * 100}%`, background: `var(--${p.got / p.max >= 0.7 ? 'green' : p.got / p.max >= 0.5 ? 'yellow' : 'coral'}-mark)` }} /></div></li>)}</ul></div>
    {st && st.hr.some(h => h != null) && <Strip s={st} ceil={ceil} />}
    {tip && <p className="aid"><ArrowBendDownRight size={18} weight="bold" /><span>{tip}</span></p>}
  </Card>
}

/** Two taps after an activity: how hard it was, and whether something hurt. */
export function FeelRow({ a }: { a: Activity }) {
  const { state, today, update } = useApp(), f = state.feels?.[a.id], [open, setOpen] = useState(false), ask = f?.effort == null && diffDays(dateOf(a), today) <= 7
  const save = (v: Feel) => update('', s => { s.feels = { ...s.feels, [a.id]: v } })
  if (!open && !ask) return <div className="feel shut">{f?.effort != null ? <>{f.pain ? <SmileySad size={20} /> : <Smiley size={20} />}<p><b>{effortWord(f.effort)}, {f.effort} of 10</b><small>{f.pain ? `${spotName(f.pain)}: ${LEVELS[(f.level ?? 1) - 1].toLowerCase()} pain` : 'No pain'}</small></p><button type="button" className="link" onClick={() => setOpen(true)}><PencilSimple size={14} /> Change</button></> : <button type="button" className="link" onClick={() => setOpen(true)}>Add how it felt</button>}</div>
  return <div className="feel">
    <p id={`e${a.id}`}><b>How hard was it?</b></p>
    <div className="effort" role="group" aria-labelledby={`e${a.id}`}>{Array.from({ length: 10 }, (_, i) => i + 1).map(n => <button type="button" key={n} aria-pressed={f?.effort === n} aria-label={`${n} of 10, ${effortWord(n)}`} onClick={() => { save({ ...f, effort: n }); setOpen(true) }}>{n}</button>)}</div>
    <p className="ends"><span>very easy</span><span>all out</span></p>
    {f?.effort != null && <><p><b>Did something hurt?</b></p><div className="chips"><button type="button" onClick={() => { save({ effort: f.effort }); setOpen(false) }}>No pain</button>{SPOTS.map(([id, name]) => <button type="button" key={id} aria-pressed={f.pain === id} onClick={() => save({ ...f, pain: id, level: f.level ?? 1 })}>{name}</button>)}</div>
      {f.pain && <><p><b>How strong?</b></p><div className="chips">{LEVELS.map((name, i) => <button type="button" key={name} aria-pressed={f.level === i + 1} onClick={() => { save({ ...f, level: (i + 1) as 1 | 2 | 3 }); setOpen(false) }}>{name}</button>)}</div></>}
      <div className="row"><Btn onClick={() => setOpen(false)}>Done</Btn></div></>}
  </div>
}
