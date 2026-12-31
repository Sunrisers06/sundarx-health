import { useMemo } from 'react'
import * as F from '../shared/fitness.ts'
import type { View } from '../shared/mafview.ts'
import { limits } from '../shared/stats.ts'
import { useApp } from './store.tsx'
import { Card, cx } from './ui.tsx'
import { go } from './shell.tsx'
import './maf.css'

/** Everything shared/fitness.ts and shared/mafview.ts ask for, from the app's own data. */
export function useBody(): { v: View; b: F.Body } {
  const { data, runs, state, plan, today, ceil } = useApp(), age = state.settings.age
  const l = useMemo(() => limits(data.activities, data.days, age, today), [data, age, today])
  return useMemo(() => ({ v: { runs, ceil, rest: l.rest, s: state.settings, plan, today }, b: { runs, days: data.days, acts: data.activities, limits: l, weights: state.weights } }), [runs, ceil, l, state.settings, state.weights, plan, today, data])
}
const HUE = { fit: 'coral', vo2: 'blue', sleep: 'pink' }, TO = { fit: ['maf', 'fit'], vo2: ['maf', 'fit'], sleep: ['health', ''] } as const
const under = (s: F.Score) => s.value == null ? (s.id === 'sleep' ? 'needs 5 recorded nights' : 'not enough runs') : s.id === 'fit' ? 'of 100' : s.id === 'vo2' ? `your best ${s.best}` : `${s.n} of 28 nights`
const tip = (s: F.Score) => s.id === 'fit' ? `Fitness, this app’s own score\n${(s.parts ?? []).map(p => `${p.name} ${Math.round(p.got)} of ${p.max}`).join(', ')}` : s.id === 'vo2' ? 'VO₂ max from your watch\nThe circle is full at the best month you ever had' : 'Sleep\nThe average of Garmin’s sleep scores on the nights your watch recorded'

/** Three circles for the past four weeks. */
export function Scores({ list }: { list: F.Score[] }) {
  const L = 2 * Math.PI * 52 // one point of VO₂ max is within what the watch can tell, so it stays grey
  return <ul className="scores">{list.map(s => { const by = s.value != null && s.was != null ? s.value - s.was : null
    return <li key={s.id}><button type="button" onClick={() => go(TO[s.id][0], TO[s.id][1])} data-tip={tip(s)} aria-label={`${s.name}: ${s.value ?? 'no data'}, ${under(s)}${by ? `, ${Math.abs(by)} ${by > 0 ? 'more' : 'less'} than four weeks ago` : ''}`}>
      <span className="scring"><svg viewBox="0 0 120 120" aria-hidden><circle cx="60" cy="60" r="52" className="track" />{s.part > 0.004 && <circle cx="60" cy="60" r="52" className="arc" style={{ stroke: `var(--${HUE[s.id]}-mark)` }} strokeDasharray={`${Math.min(1, s.part) * L} ${L}`} transform="rotate(-90 60 60)" />}</svg><b>{s.value ?? '—'}</b></span>
      <span className="scname"><b>{s.name}</b><small>{under(s)}</small>{by != null && <small className={cx('scby', Math.abs(by) > (s.id === 'vo2' ? 1 : 0) && (by > 0 ? 'up' : 'down'))}>{by === 0 ? 'no change' : `${by > 0 ? '+' : '−'}${Math.abs(by)} in 4 weeks`}</small>}</span></button></li> })}</ul>
}
/** The block on the home page. */
export function ScoresCard() {
  const { v, b } = useBody(), list = useMemo(() => F.scoresOf(v, b), [v, b])
  if (list.every(s => s.value == null)) return null
  return <Card title="Your scores" side={<span className="muted small">past 4 weeks</span>}><Scores list={list} /></Card>
}
