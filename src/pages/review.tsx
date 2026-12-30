import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CaretLeft, CaretRight, CheckCircle, Heartbeat, Lightning, ListChecks, Moon, PersonSimpleRun, Scales, Smiley, ThumbsUp, Wrench } from '@phosphor-icons/react'
import type { Sport } from '../../shared/types.ts'
import { addDays, DAYS, diffDays, range, short, weekday, weekStart } from '../../shared/dates.ts'
import { ceilingOf, dateOf } from '../../shared/maf.ts'
import { buildPlan, KIND_NAME, outlook } from '../../shared/plan.ts'
import { hm } from '../../shared/recovery.ts'
import { asks, review, reviewWeek, type Review as Week, type Shift } from '../../shared/review.ts'
import { effortWord, LEVELS, spotName } from '../../shared/score.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, IconBtn } from '../ui.tsx'
import { int, km } from '../format.ts'
import { go } from '../shell.tsx'
import { PageHead } from '../head.tsx'
import { SPORT_ICON } from './picture.tsx'
import { dayLong } from './shared.tsx'

const SPORT: Record<Sport, [string, string]> = { run: ['run', 'runs'], football: ['football game', 'football games'], gym: ['gym session', 'gym sessions'], walk: ['walk', 'walks'], ride: ['ride', 'rides'], other: ['other activity', 'other activities'] }
const HUE: Record<Sport, string> = { run: 'coral', ride: 'green', walk: 'blue', gym: 'yellow', football: 'aqua', other: 'pink' }
const many = ([s, n]: [Sport, number]) => `${n} ${SPORT[s][n === 1 ? 0 : 1]}`
const span = (w: string) => { const e = addDays(w, 6); return `${w.slice(0, 7) === e.slice(0, 7) ? Number(w.slice(8)) : short(w)} to ${short(e)} ${e.slice(0, 4)}` }
const useWeek = (week: string) => { const { data, state, plan, today } = useApp(); return useMemo(() => review({ acts: data.activities, days: data.days, state, plan, today }, week), [data, state, plan, today, week]) }

/** Seven days: pale is the plan, solid is what you ran. */
function DayBars({ r, today, small }: { r: Week; today: string; small?: boolean }) {
  const top = Math.max(4, ...r.days.map(x => Math.max(x.plan, x.did))), any = r.days.some(x => x.others.length)
  return <ol className={cx('rvbars', small && 'small', any && 'icons')}>{r.days.map(x => { const did = x.did > 0.1, say = [did ? `ran ${km(x.did)} km` : '', x.plan ? `plan ${km(x.plan)} km` : '', ...x.others.map(s => SPORT[s][0])].filter(Boolean).join(', ') || 'nothing recorded'
    return <li key={x.d}><button type="button" disabled={x.d > today} className={cx(x.d === today && 'now')} aria-label={`${dayLong(x.d)}: ${say}`} data-tip={`${dayLong(x.d)}\n${say[0].toUpperCase()}${say.slice(1)}`} onClick={() => go('today', x.d === today ? '' : x.d)}>
      <span className="rvcol"><b style={{ bottom: `calc(${(Math.max(did ? x.did : 0, x.plan) / top) * 100}% + 3px)` }} className={cx(!did && 'pale')}>{did ? km(x.did) : x.plan ? km(x.plan) : ''}</b>{x.plan > 0 && <i className="want" style={{ height: `${(x.plan / top) * 100}%` }} />}{did && <i className="did" style={{ height: `${(x.did / top) * 100}%` }} />}</span>
      {any && <span className="rvsport">{x.others.slice(0, 2).map(s => { const I = SPORT_ICON[s]; return <I key={s} size={small ? 14 : 16} style={{ color: `var(--${HUE[s]}-mark)` }} /> })}</span>}
      <small>{DAYS[weekday(x.d)]}</small></button></li> })}</ol>
}

export function Review({ arg }: { arg: string }) {
  const { data, today } = useApp(), last = weekStart(today), first = data.activities.length ? weekStart(dateOf(data.activities.at(-1)!)) : last
  const ok = /^\d{4}-\d\d-\d\d$/.test(arg) && !Number.isNaN(Date.parse(arg)) && weekStart(arg) <= last && weekStart(arg) >= first, ready = reviewWeek(today), week = ok ? weekStart(arg) : ready < first ? last : ready
  const r = useWeek(week), to = (w: string) => go('review', w === ready ? '' : w), left = diffDays(today, r.end)
  const state = r.open && week !== ready ? `Not finished, ${left === 0 ? 'last day' : `${left} ${left === 1 ? 'day' : 'days'} to go`}` : week === ready ? (r.open ? 'This week, ready to look back on' : 'Last week, ready to look back on') : 'Finished'
  return <><PageHead title={<>{span(week)}<small className={cx(r.open && week !== ready && 'rvopen')}>{state}</small></>}>
    {week !== ready && <span className="wideonly"><Btn onClick={() => to(ready)}>{ready === last ? 'This week' : 'Last week'}</Btn></span>}
    <span className="row tight"><IconBtn label="Week before" disabled={week <= first} onClick={() => to(addDays(week, -7))}><CaretLeft weight="bold" /></IconBtn><IconBtn label="Week after" disabled={week >= last} onClick={() => to(addDays(week, 7))}><CaretRight weight="bold" /></IconBtn></span></PageHead>
    <div className="rv" key={week}><Answer r={r} /><Body r={r} />
      <div className="rvtwo">
        {r.well.length > 0 && <Card title="What went well" icon={<ThumbsUp />} className="rvwell"><ul>{r.well.map(t => <li key={t}><CheckCircle size={22} />{t}</li>)}</ul></Card>}
        <section className={cx('card rvfix', asks(r) ? 'ask' : 'calm', !r.well.length && 'full')}><span className={cx('blob lg', asks(r) ? 'yellow' : 'green')}>{asks(r) ? <Wrench size={25} /> : <CheckCircle size={25} />}</span><div><p>{asks(r) ? (r.open && week !== ready ? 'Look at this now' : 'One thing to fix') : 'Next'}</p><h2>{r.fix.title}</h2><p className="rvtext">{r.fix.text}</p></div></section>
      </div>
      {week === ready && <Decide r={r} key={week} />}
    </div></>
}

/** The first glance: how far, against the plan, and how well. */
function Answer({ r }: { r: Week }) {
  const { today, state } = useApp(), ceil = ceilingOf(state.settings), share = r.planned ? r.done / r.planned : null, noPlan = !r.whole
  const facts: [string, string, string][] = [
    ['Runs', String(r.runs), r.toRun ? `of ${r.toRun}` : ''], ...(r.score != null ? [['Run score', String(r.score), 'of 100'] as [string, string, string]] : []),
    ...(r.known ? [['Under the ceiling', String(r.under), `of ${r.known}`] as [string, string, string]] : []), ...(r.runs ? [[`At ${ceil - 10}–${ceil} bpm`, int(r.band), 'min'] as [string, string, string]] : [])]
  return <section className="card rvtop"><div><p className="hero">{km(r.done)}<span>km{r.planned > 0 && ` of ${km(r.planned)}`}</span></p>
    <p className="sub">{noPlan ? 'There was no plan for this week' : share == null ? (r.open ? `${km(r.whole)} km planned this week` : 'Only days off were planned') : r.open && r.whole > r.planned ? `${int(share * 100)}% of the plan so far, ${km(r.whole)} km in the whole week` : `${int(share * 100)}% of the plan`}</p>
    <dl className="facts">{facts.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd>{b}{c && <small>{c}</small>}</dd></div>)}</dl></div>
    {(r.whole > 0 || r.done > 0 || r.others.length > 0) && <div><DayBars r={r} today={today} /><ul className="legend inline"><li><u className="k coral" />Run</li>{!noPlan && <li><u className="k" />Planned</li>}{r.others.map(([s]) => { const I = SPORT_ICON[s]; return <li key={s}><I size={16} style={{ color: `var(--${HUE[s]}-mark)` }} />{s === 'gym' ? 'Gym' : `${s[0].toUpperCase()}${s.slice(1)}`}</li> })}</ul></div>}
  </section>
}

/** Sleep, load, feeling and weight. A card without data is left out. */
function Body({ r }: { r: Week }) {
  const ratio = r.usual > 40 ? r.load / r.usual : null, pct = ratio == null ? 0 : Math.round((ratio - 1) * 100)
  const cards = [
    r.sleep != null && { k: 'Sleep a night', I: Moon, hue: 'pink', v: hm(r.sleep), s: `${r.nights} of ${r.past} nights recorded, ${r.good} at your goal`, warn: false },
    r.load > 0 && { k: 'Training load', I: Lightning, hue: 'blue', v: int(r.load), s: ratio == null ? 'no usual week to compare' : r.open ? `usual week ${int(r.usual)}` : Math.abs(pct) < 8 ? 'like your usual week' : `${Math.abs(pct)}% ${pct > 0 ? 'above' : 'below'} usual`, warn: ratio != null && ratio > 1.4 },
    r.effort != null && { k: 'How it felt', I: Smiley, hue: 'yellow', v: `${km(r.effort)}`, s: `of 10, ${effortWord(Math.round(r.effort)).toLowerCase()}`, warn: false },
    r.pains.length > 0 && { k: 'Pain', I: Heartbeat, hue: 'coral', v: spotName(r.pains[0].spot), s: `${LEVELS[r.pains[0].level - 1].toLowerCase()}, ${r.pains[0].n === 1 ? 'once' : `${r.pains[0].n} times`} in two weeks${r.pains.length > 1 ? `. Also ${r.pains.slice(1).map(p => spotName(p.spot).toLowerCase()).join(', ')}` : ''}`, warn: true },
    r.weight != null && { k: 'Weight', I: Scales, hue: 'aqua', v: Math.abs(r.weight) < 0.05 ? 'Same' : `${r.weight > 0 ? '+' : '−'}${Math.abs(r.weight).toFixed(1)} kg`, s: 'your trend this week', warn: false },
    r.others.length > 0 && { k: 'Other sports', I: SPORT_ICON[r.others[0][0]] ?? PersonSimpleRun, hue: 'green', v: String(r.others.reduce((n, x) => n + x[1], 0)), s: r.others.map(many).join(', '), warn: false },
  ].filter(x => !!x)
  return cards.length ? <div className={cx('rvcards', cards.length > 4 && `n${cards.length}`)}>{cards.map(c => <section key={c.k} className={cx('card', c.warn && 'warn')}><span className="stat-h"><span className={cx('blob', c.hue)}><c.I size={20} /></span>{c.k}</span><b>{c.v}</b><small>{c.s}</small></section>)}</div> : null
}

/** The offer for the week ahead, or a plain "Done". Your answer is kept with the week. */
function Decide({ r }: { r: Week }) {
  const { state, plan, runs, today, update } = useApp(), s = state.settings, said = state.reviews?.[r.week], o = r.offer, next = addDays(r.week, 7), [busy, setBusy] = useState(false)
  useEffect(() => { setBusy(false) }, [said])
  const word = next < today ? 'the rest of this week' : next === today ? 'this week' : 'next week'
  const ahead = range(next, addDays(next, 6)).reduce((n, d) => { const x = plan.byDate.get(d); return n + (x && !x.paused && d >= s.started ? x.km : 0) }, 0)
  const year = useMemo(() => { if (!o) return null; const p = structuredClone(state.plan); for (const x of o.days) p.overrides[x.d] = { kind: x.kind, km: x.km }; return [outlook(plan, s, state.plan, runs, today).forecast, outlook(buildPlan(s, p, runs, today), s, p, runs, today).forecast] }, [o, state.plan, plan, s, runs, today])
  const list: (Omit<Shift, 'was'> & Partial<Shift>)[] = [...(o?.days ?? []), ...(o?.kept ?? [])].sort((a, b) => (a.d < b.d ? -1 : 1))
  const answer = (yes: boolean) => {
    if (busy || said) return
    setBusy(true)
    update(yes ? `${word[0].toUpperCase()}${word.slice(1)} is changed` : o ? 'The plan stays as it is' : 'Week closed', q => {
      if (q.reviews?.[r.week]) return
      if (yes && o) for (const x of o.days) q.plan.overrides[x.d] = { kind: x.kind, km: x.km }
      q.reviews = { ...q.reviews, [r.week]: { d: today, yes } }
    })
  }
  if (said) return <section className="card rvsaid"><span className="blob green"><CheckCircle size={22} /></span><div><h2>{said.yes ? 'You changed the plan' : 'You closed this week'}</h2><p>{ahead ? `${next < today ? 'This week' : 'Next week'} has ${km(ahead)} km. ` : ''}Looked back on {short(said.d)}.</p></div><div className="row">{!said.yes && o && <Btn onClick={() => update('', q => { delete q.reviews![r.week] })}>Look at the offer again</Btn>}<Btn onClick={() => go('plan')}>Open plan<ArrowRight weight="bold" size={15} /></Btn></div></section>
  if (!o) return <section className="card rvsaid"><span className="blob blue"><ListChecks size={22} /></span><div><h2>{asks(r) ? 'The plan stays as it is' : `Ready for ${word}`}</h2><p>{ahead ? `${km(ahead)} km ${next < today ? 'planned this week' : 'planned'}.` : 'Nothing is planned.'}</p></div><div className="row"><Btn kind="main" disabled={busy} onClick={() => answer(false)}>Done</Btn></div></section>
  return <Card title={`Change ${word}?`} className="rvoffer"><div className="rvo">
    <div><h3>{o.title}</h3><p>{o.text}</p><dl className="rvsum"><div><dt>{o.begun ? 'This week' : 'Next week'}</dt><dd><s>{km(o.from)}</s><ArrowRight weight="bold" size={17} /><b>{km(o.to)}</b> km</dd></div>{year && Math.round(year[0]) !== Math.round(year[1]) && <div><dt>Year forecast</dt><dd><s>{int(year[0])}</s><ArrowRight weight="bold" size={17} /><b>{int(year[1])}</b> km</dd></div>}</dl></div>
    <ul>{list.map(x => x.was
      ? <li key={x.d}><span><b>{dayLong(x.d)}</b><small>{x.kind !== x.was.kind ? `${KIND_NAME[x.was.kind]} becomes ${KIND_NAME[x.kind].toLowerCase()}` : KIND_NAME[x.kind]}{state.plan.overrides[x.d] && ', set by you'}</small></span><span className="rvft"><s>{km(x.was.km)}</s><ArrowRight weight="bold" size={14} /><b>{km(x.km)}</b> km</span></li>
      : <li key={x.d} className="stay"><span><b>{dayLong(x.d)}</b><small>{KIND_NAME[x.kind]}, set by you</small></span><span className="rvft">stays {km(x.km)} km</span></li>)}</ul></div>
    {o.race && <p className="aid"><span>{o.race} stays in the plan. {r.fix.id === 'pain' ? 'Start only if nothing hurts.' : ''}</span></p>}
    <div className="rvgo"><Btn kind="main" disabled={busy} onClick={() => answer(true)}>Yes, change {word}</Btn><Btn disabled={busy} onClick={() => answer(false)}>No, keep the plan</Btn></div>
  </Card>
}

/** This week on the home page. */
export function WeekCard() {
  const { state, today, data } = useApp(), week = weekStart(today), r = useWeek(week), ready = reviewWeek(today), first = data.activities.length ? weekStart(dateOf(data.activities.at(-1)!)) : week, ask = ready >= first && !state.reviews?.[ready]
  const togo = r.days.filter(x => x.d >= today && x.did < 0.5).reduce((n, x) => n + x.plan, 0)
  return <Card title="This week" className="rvweek" side={<button type="button" className="link" onClick={() => go('review', ready === week ? '' : week)}>Details</button>}><div className="rvw">
    <div><p className="metric">{km(r.done)}<small>{r.whole ? `of ${km(r.whole)} km` : 'km'}</small></p><p className="muted">{r.runs} {r.runs === 1 ? 'run' : 'runs'}{togo > 0 ? `, ${km(togo)} km to go` : r.whole ? ', nothing left to run' : ''}</p></div>
    <DayBars r={r} today={today} small /></div>
    {ask && <button type="button" className="rvask" onClick={() => go('review')}><span className="blob yellow"><ListChecks size={20} /></span><span><b>{ready === week ? 'Your week is ready' : 'Last week is ready'}</b><small>Look back and choose what comes next</small></span><ArrowRight weight="bold" size={17} /></button>}
  </Card>
}
