import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ArrowUUpLeft, Bed, Briefcase, Gift, CaretLeft, CaretRight, CheckCircle, DotsSixVertical, DownloadSimple, Lock, Pause as PauseIcon, Play, XCircle, Barbell } from '@phosphor-icons/react'
import type { Kind, RaceDay } from '../../shared/types.ts'
import { addDays, DAYS, DAYS_LONG, diffDays, iso, monthOf, MONTHS_LONG, range, short, weekday, weekStart } from '../../shared/dates.ts'
import { buildPlan, KIND_NAME, kmBetween, kmOn, monthGoal, outlook, spreadFor, statusOf, type Session } from '../../shared/plan.ts'
import { settle } from '../../shared/settle.ts'
import { extraOn, ics, INFO, nearRace, weekSums } from '../../shared/coach.ts'
import { CoachNotes, Profile, RaceCard, RaceSheet, SessionCard, useCoach, WeekBrief } from '../coach.tsx'
import { useApp } from '../store.tsx'
import { Btn, Calendar, Card, cx, IconBtn, Modal, Stepper, Switch, Tabs } from '../ui.tsx'
import { DotColumns, Rings } from '../charts.tsx'
import { int, km } from '../format.ts'
import { PageHead } from '../head.tsx'
import { DaySheet, KIND_HUE, KIND_ICON, dayLong } from './shared.tsx'
import { Season } from './season.tsx'
import { BusySheet, Distances, LongGoal, SurpriseSet } from '../planmore.tsx'
import { OnePlan } from '../oneplan.tsx'
import { isOpen, surpriseOn } from '../../shared/surprise.ts'
import { mix, mixOf, setMix, swapGym, type GymDay } from '../../shared/gym.ts'
import { useGymDay } from '../gymday.tsx'

type View = 'week' | 'month' | 'year' | 'set'

const viewOf = (arg: string): View => (arg === 'year' || arg === 'month' || arg === 'set' ? arg : 'week')
export function PlanPage({ arg }: { arg: string }) {
  const { state, plan, runs, today, ceil, update, undo, canUndo } = useApp(), s = state.settings
  const y0 = `${s.year}-01-01`, y1 = `${s.year}-12-31`, inYear = (d: string) => (d < y0 ? y0 : d > y1 ? y1 : d)
  const [view, setView] = useState<View>(viewOf(arg)), [at, setAt] = useState(today), [edit, setEdit] = useState<string | null>(null), [pause, setPause] = useState(false), [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null)
  const gymOf = useGymDay(), { gear, ids, work } = useCoach(), sums = useMemo(() => weekSums(plan, ids, gear, s, state.plan), [plan, ids, gear, s, state.plan]), [sel, setSel] = useState<string | null>(null), [race, setRace] = useState<RaceDay | 'new' | null>(null), panel = useRef<HTMLDivElement>(null)
  useEffect(() => { setView(viewOf(arg)) }, [arg])
  const o = useMemo(() => outlook(plan, s, state.plan, runs, today), [plan, s, state.plan, runs, today])
  const week = weekStart(at), wk = plan.weeks.find(w => w.start === week), m = monthOf(inYear(at)), paused = state.plan.pauses.find(p => today >= p.from && today <= p.to), later = state.plan.pauses.find(p => p.from > today)
  const inWeek = wk?.sessions.filter(x => x.d >= s.started && x.d <= y1) ?? [], shown = inWeek.find(x => x.d === sel)?.d ?? inWeek.find(x => x.d >= today && (x.km > 0 || gymOf(x.d)))?.d ?? inWeek.at(-1)?.d, sum = sums.find(v => v.week.start === week)
  const open = (d: string) => { setSel(d); requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })) }
  const nextRace = [...(state.plan.races ?? [])].filter(r => r.d >= today).sort((a, b) => a.d.localeCompare(b.d))[0]
  const move = (n: number) => { const d = view === 'week' ? addDays(at, 7 * n) : iso(s.year, m + n, 1); if (d >= weekStart(y0) && d <= y1) setAt(d) }
  const swap = (a: string, b: string) => { const x = plan.byDate.get(a)!, y = plan.byDate.get(b)!; if (a === b || x.paused || y.paused || x.kind === 'race' || y.kind === 'race') return; update(`${(!x.km && gymOf(a)?.name) || KIND_NAME[x.kind]} moved to ${DAYS_LONG[weekday(b)]}`, q => { swapGym(q.plan, q.settings, a, b); q.plan.overrides[b] = { kind: x.kind, km: x.km }; q.plan.overrides[a] = { kind: y.kind, km: y.km }; const v = { ...q.plan.works }, wa = v[a], wb = v[b]; delete v[a]; delete v[b]; if (wa) v[b] = wa; if (wb) v[a] = wb; q.plan.works = v }) }
  const sp = spreadFor(o.behind, s, today)
  const setDays = (off: number[], long = s.longDay) => update('Weekly pattern changed', q => { q.settings.offDays = off; q.settings.longDay = off.includes(long) ? [0, 6, 5, 4, 3, 2, 1].find(d => !off.includes(d))! : long })
  const pattern = mixOf(s), remix = (rest: number, long: number) => update('Weekly pattern changed', q => setMix(q, mix(rest, long), runs, today))
  const title = view === 'week' ? `${short(week)} to ${short(addDays(week, 6))}` : `${MONTHS_LONG[m]} ${s.year}`

  const cell = (x: Session) => { const st = statusOf(x, runs, today), did = kmOn(runs, x.d); return { st, did } }
  return <><PageHead title="Plan"><Tabs label="View" value={view} onChange={setView} options={[['week', 'Week'], ['month', 'Month'], ['year', 'Season'], ['set', 'Adjust']]} />
      <Btn onClick={undo} disabled={!canUndo}><ArrowUUpLeft weight="bold" />Undo</Btn>
      {paused || later ? <Btn kind="main" onClick={() => update('Plan resumed', q => { q.plan.pauses = paused ? q.plan.pauses.map(p => p.from === paused.from ? { ...p, to: addDays(today, -1) } : p).filter(p => p.to >= p.from) : q.plan.pauses.filter(p => p.from !== later!.from) })}><Play />{paused ? 'Resume plan' : 'Cancel pause'}</Btn> : <Btn kind="main" onClick={() => setPause(true)}><PauseIcon />Pause plan</Btn>}</PageHead>

    {o.behind >= 3 && <div className="banner"><p><b>{km(o.behind)} km</b> of planned running is open</p><div className="row"><Btn onClick={() => update('Let go. The plan carries on as it is', q => { q.plan.settled += o.behind })}>Let it go</Btn><Btn kind="main" onClick={() => update(`Spread over ${sp.weeks} weeks`, q => { q.plan.settled += o.behind; q.plan.spreads.push(sp) })}>Spread over {sp.weeks} weeks</Btn></div></div>}

    <div className="planstats"><Card><dl><dt>Run in {s.year}</dt><dd>{km(o.actual)}<small>km</small></dd></dl></Card><Card><dl><dt>Year target</dt><dd>{int(s.yearTarget)}<small>km</small></dd></dl></Card><Card><dl><dt>On plan you reach</dt><dd>{int(o.forecast)}<small>km</small></dd></dl></Card><Card><dl><dt>Heart-rate band</dt><dd>{ceil - 10}–{ceil}<small>bpm</small></dd></dl></Card></div>

    {(view === 'week' || view === 'month') && <Card title={title} className="cal-card" side={<>{view === 'week' && wk && <span className="muted">{km(wk.sessions.reduce((n, x) => n + x.km, 0))} km{wk.near === 'race' ? ', race week' : wk.near === 'taper' ? ', taper' : wk.light ? ', lighter week' : ''}</span>}{view === 'month' && <span className="muted">{km(kmBetween(runs, iso(s.year, m, 1), iso(s.year, m + 1, 0)))} of {state.bank?.goals[m] ?? monthGoal(plan, s, m, state.plan.rate)} km</span>}
      <span className="row tight">{view === 'week' && addDays(week, 6) >= today && <Btn onClick={() => setBusy(true)}><Briefcase />Busy days</Btn>}<IconBtn label="Earlier" onClick={() => move(-1)}><CaretLeft weight="bold" /></IconBtn><Btn onClick={() => setAt(today)}>Today</Btn><IconBtn label="Later" onClick={() => move(1)}><CaretRight weight="bold" /></IconBtn></span></>}>
      {view === 'week' && <div className="week">{range(week, addDays(week, 6)).map(d => { const x = plan.byDate.get(d), pre = !x || d < s.started || d > y1; if (pre) return <div key={d} className="day blank"><header><b>{DAYS[weekday(d)]}</b><span>{Number(d.slice(8))}</span></header>{kmOn(runs, d) > 0.5 && <p>{km(kmOn(runs, d))} km run</p>}</div>
        const { st, did } = cell(x), I = KIND_ICON[x.kind], can = d >= today && !x.paused, w = work(x), add = wk ? extraOn(wk, d, s) : null, gym = gymOf(d), only = !!gym && !x.km && did < 0.5, isRace = x.kind === 'race', gift = surpriseOn(plan, state.plan, d)
        return <div key={d} className={cx('day', x.paused ? 'none' : only ? 'yellow' : KIND_HUE[x.kind], d === today && 'now', over === d && drag !== d && 'over', shown === d && 'sel', st)} onClick={() => open(d)} draggable={can && !isRace} onDragStart={e => { setDrag(d); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', d) }} onDragEnd={() => { setDrag(null); setOver(null) }} onDragOver={e => { if (drag && can) { e.preventDefault(); setOver(d) } }} onDragLeave={() => setOver(null)} onDrop={e => { e.preventDefault(); if (drag && can) swap(drag, d); setDrag(null); setOver(null) }}>
          <header><b>{DAYS[weekday(d)]}</b><span>{Number(d.slice(8))}</span>{can && !isRace && <DotsSixVertical className="grip" weight="bold" aria-hidden />}</header>
          {only ? <Barbell size={26} /> : <I size={26} />}<h3><button type="button" aria-expanded={shown === d}>{x.paused ? 'Paused' : isRace ? nearRace(state.plan, d)?.name ?? 'Race' : only ? gym.name : w.name}</button></h3>{only && <p className="day-s solo">{gym.min} min, <br />{gym.moves.length} exercises</p>}{x.km > 0 && !x.paused && <><p className="day-km">{km(x.km)}<small>km</small></p><p className="day-s">{w.min} min <br /><span className="wide-in">{Math.round(w.lo)}–{Math.round(w.hi)} bpm</span></p><Profile w={w} g={gear} /></>}
          {!x.paused && (gym && !only ? <p className="day-g"><Barbell size={14} />{gym.name}</p> : add && <p className="day-g"><Barbell size={14} />{add.name}</p>)}
          {gift && <p className="day-g gift"><Gift size={14} weight="fill" />{isOpen(state.plan, d, today) ? gift.name : 'Surprise'}</p>}
          {x.fasterLocked && <p className="day-g" data-tip={'Faster run\nOpens when your MAF pace improves by 1% over eight weeks'} tabIndex={0}><Lock size={14} />Faster run</p>}
          <footer>{st === 'done' || st === 'extra' ? <span><CheckCircle />{km(did)} km run</span> : st === 'missed' ? <span><XCircle />Missed</span> : st === 'partial' ? <span>{km(did)} km run</span> : only && gym.went ? <span><CheckCircle />Done</span> : null}
            {can && <div className="row tight" onClick={e => e.stopPropagation()}><button type="button" className="mini" onClick={() => (isRace ? setRace(nearRace(state.plan, d) ?? null) : setEdit(d))}>Change</button>{x.kind !== 'off' && !isRace && <button type="button" className="mini" aria-label={`Take ${dayLong(d)} off`} data-tip="Take this day off" onClick={() => update(`${DAYS_LONG[weekday(d)]} is a day off`, q => { q.plan.overrides[d] = { kind: 'off', km: 0 } })}><Bed size={15} /></button>}</div>}</footer>
        </div> })}</div>}

      {view === 'month' && <div className="month"><div className="dows">{[1, 2, 3, 4, 5, 6, 0].map(d => <span key={d}>{DAYS[d]}</span>)}</div><div className="mgrid">{range(weekStart(iso(s.year, m, 1)), addDays(weekStart(iso(s.year, m + 1, 0)), 6)).map(d => { const x = plan.byDate.get(d), gym = gymOf(d); if (monthOf(d) !== m || !x) return <span key={d} className="mday other" />
        const { st, did } = cell(x), only = !!gym && !x.km && did < 0.5, I = only ? Barbell : KIND_ICON[x.kind]
        return <button type="button" key={d} disabled={d < s.started} className={cx('mday', x.paused ? 'none' : only ? 'yellow' : KIND_HUE[x.kind], d === today && 'now', st)} aria-label={`${dayLong(d)}: ${x.paused ? 'paused' : only ? gym.name : INFO[ids.get(d) ?? 'easy'].name} ${x.km || ''}`} data-tip={only ? `${gym.name}\n${gym.min} min` : x.paused || !x.km ? undefined : `${x.kind === 'race' ? nearRace(state.plan, d)?.name : INFO[ids.get(d) ?? 'easy'].name}\n${work(x).min} min`} onClick={() => { setAt(d); setSel(d); setView('week') }}><span>{Number(d.slice(8))}</span><b>{x.paused ? '' : did > 0.5 ? km(did) : x.km || ''}</b>{did > 0.5 ? <CheckCircle size={16} /> : st === 'missed' ? <XCircle size={16} /> : <I size={16} />}</button> })}</div>
        <ul className="legend inline kindsleg">{(Object.keys(KIND_NAME) as Kind[]).map(k => <li key={k}><u className={cx('k', KIND_HUE[k], 'soft')} />{KIND_NAME[k]}</li>)}{s.gym && <li><Barbell size={16} />Gym</li>}</ul></div>}

    </Card>}

    {view === 'week' && <><div ref={panel} className="panelmark">{shown && <SessionCard key={shown} d={shown} onEdit={() => setEdit(shown)} onOff={() => update(`${DAYS_LONG[weekday(shown)]} is a day off`, q => { q.plan.overrides[shown] = { kind: 'off', km: 0 } })} />}</div>
      <div className="two">{sum && <WeekBrief sum={sum} all={sums} onWeek={w => { setAt(w); setSel(null) }} />}<CoachNotes onRace={() => setRace(nextRace ?? 'new')} /></div></>}
    {view === 'year' && <Season sums={sums} gear={gear} ids={ids} onWeek={w => { setAt(w < y0 ? y0 : w); setSel(null); setView('week') }} onMonth={i => { setAt(iso(s.year, i, 1)); setView('month') }} />}

    {(view === 'week' || view === 'month') && <Totals />}
    {view === 'year' && <div className="blocks"><RaceCard onOpen={r => setRace(r ?? 'new')} /></div>}

    {view === 'set' && <div className="two adjust2"><OnePlan onWeek={w => { setAt(w < y0 ? y0 : w); setSel(null); setView('week') }} /><div className="pmcol">
      <LongGoal />
      {!state.plan.climb && <Card title="Your weekly pattern"><div className="field col"><b>Running days</b><div className="chips days">{[1, 2, 3, 4, 5, 6, 0].map(d => { const on = !s.offDays.includes(d), n = 7 - s.offDays.length, lock = on ? n <= 3 : n >= 6; return <button type="button" key={d} aria-pressed={on} disabled={lock} data-tip={lock ? (on ? 'Keep at least three running days' : 'Keep one day off a week. Free another day first') : on ? `Make ${DAYS_LONG[d]} a day off` : `Run on ${DAYS_LONG[d]}`} onClick={() => setDays(on ? [...s.offDays, d] : s.offDays.filter(v => v !== d))}>{DAYS[d]}</button> })}</div><small>{7 - s.offDays.length} runs a week. {pattern ? `Gym: ${DAYS_LONG[pattern.lower]} and ${DAYS_LONG[pattern.upper]}. Rest: ${DAYS_LONG[pattern.rest]}` : `Off: ${s.offDays.map(d => DAYS_LONG[d]).join(', ')}`}</small></div>
        <div className="field col"><b>{pattern ? 'Rest day' : 'Move the day off'}</b><div className="chips days">{[1, 2, 3, 4, 5, 6, 0].map(d => <button type="button" key={d} disabled={!!pattern && d === s.longDay} aria-pressed={pattern ? pattern.rest === d : s.offDays.length === 1 && s.offDays[0] === d} onClick={() => (pattern ? remix(d, s.longDay) : setDays([d]))}>{DAYS[d]}</button>)}</div>{pattern && <small>The gym days move along, so your legs stay fresh for the long run</small>}</div>
        <div className="field col"><b>Long run</b><div className="chips days">{[1, 2, 3, 4, 5, 6, 0].filter(d => (pattern ? d !== pattern.rest : !s.offDays.includes(d))).map(d => <button type="button" key={d} aria-pressed={d === s.longDay} onClick={() => (pattern ? remix(pattern.rest, d) : setDays(s.offDays, d))}>{DAYS[d]}</button>)}</div></div>
        <div className="field"><div><b>{s.gym ? 'Mobility' : 'Strength and mobility'}</b><small>{s.gym ? 'Short stretches after the long run. Your strength work is in Gym' : 'Two short home sessions a week, away from hard runs'}</small></div><Switch label="Strength and mobility" on={s.extras !== false} onChange={v => update(v ? 'Strength and mobility are on' : 'Strength and mobility are off', q => { q.settings.extras = v })} /></div></Card>}
      <ToCalendar /></div>
      <div className="pmcol"><SurpriseSet />
      {!state.plan.climb && <YearTarget />}
      <RaceCard onOpen={r => setRace(r ?? 'new')} />
    </div>
    <details className="byhand pmwide"><summary>Fixed run distances instead</summary><Distances /></details></div>}
    {edit && <DaySheet d={edit} onClose={() => setEdit(null)} />}{pause && <PauseSheet onClose={() => setPause(false)} />}{busy && <BusySheet week={week} onClose={() => setBusy(false)} />}{race && <RaceSheet race={race === 'new' ? undefined : race} onClose={() => setRace(null)} />}
  </>
}

/** This week and month against their targets, and the weeks around now. */
function Totals() {
  const { state, plan, runs, today } = useApp(), s = state.settings, week = weekStart(today), mon = today < `${s.year}-01-01` ? 0 : today > `${s.year}-12-31` ? 11 : monthOf(today)
  const goal = Math.max(1, plan.weeks.find(w => w.start === week)?.sessions.reduce((n, v) => n + v.km, 0) ?? 0), did = kmBetween(runs, week, addDays(week, 6)), mDid = kmBetween(runs, iso(s.year, mon, 1), iso(s.year, mon + 1, 0)), mGoal = state.bank?.goals[mon] ?? monthGoal(plan, s, mon, state.plan.rate)
  const dots = useMemo(() => Array.from({ length: 26 }, (_, i) => addDays(week, 7 * (i - 13))).map(w => {
    const p = plan.weeks.find(v => v.start === w), done = kmBetween(runs, w, addDays(w, 6)), ahead = p?.sessions.reduce((n, v) => n + (v.d >= today ? Math.max(0, v.km - kmOn(runs, v.d)) : 0), 0) ?? 0
    return { start: w, done, planned: w < week ? 0 : done + ahead, now: w === week }
  }), [plan, runs, week, today])
  return <div className="dash totals"><Card title="Targets" className="ringcard"><Rings outer={did / goal} inner={mDid / mGoal}><b>{int((did / goal) * 100)}%</b><span>this week</span></Rings>
      <ul className="legend"><li><u className="k coral" />Week<b>{km(did)} of {km(goal)} km</b></li><li><u className="k blue" />{MONTHS_LONG[mon]}<b>{km(mDid)} of {mGoal} km</b></li></ul></Card>
    <Card title="Weekly distance" className="dotcard" side={<ul className="legend inline"><li><u className="k coral" />Run</li><li><u className="k pale" />Planned</li></ul>}><DotColumns weeks={dots} /></Card></div>
}

/** Every session as an all-day event, for the calendar on the phone. */
function ToCalendar() {
  const gymOf = useGymDay()
  const { state, plan, today, say } = useApp(), s = state.settings, { gear, ids } = useCoach(), [span, setSpan] = useState<'4' | '12' | 'all'>('4'), [at, setAt] = useState('')
  const save = () => {
    const to = span === 'all' ? `${s.year}-12-31` : addDays(today, Number(span) * 7 - 1), url = URL.createObjectURL(new Blob([ics(plan, ids, gear, state.plan, today, to, at || undefined, range(today, to).map(gymOf).filter(g => g != null && !g.done) as GymDay[])], { type: 'text/calendar' })), a = document.createElement('a')
    a.href = url; a.download = 'running-plan.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); say('Calendar file saved. Open it to add the runs')
  }
  return <Card title="Phone calendar"><p className="lead">Saves a file with every run and its steps{s.gym && ', and your gym days'}. Open it on your phone or in Google, Apple or Outlook calendar.</p>
    <div className="chips">{([['4', '4 weeks'], ['12', '12 weeks'], ['all', 'Rest of the year']] as const).map(([v, l]) => <button type="button" key={v} aria-pressed={v === span} onClick={() => setSpan(v)}>{l}</button>)}</div>
    <div className="field"><div><b>Remind me</b><small>15 minutes before each run</small></div><Switch label="Remind me before each run" on={!!at} onChange={v => setAt(v ? '06:30' : '')} /></div>{at && <label className="field"><b>I start running at</b><input className="input clockin" type="time" value={at} onChange={e => e.target.value && setAt(e.target.value)} /></label>}
    <div className="row end"><Btn kind="main" onClick={save}><DownloadSimple weight="bold" />Save calendar file</Btn></div></Card>
}

function YearTarget() {
  const { state, runs, today, plan, update, ctx } = useApp(), s = state.settings, [v, setV] = useState(s.yearTarget)
  const lastYear = kmBetween(runs, `${s.year - 1}-01-01`, `${s.year - 1}-12-31`), years = new Map<string, number>(); runs.forEach(r => years.set(r.start.slice(0, 4), (years.get(r.start.slice(0, 4)) ?? 0) + r.km))
  const best = [...years].filter(([y]) => Number(y) < s.year).sort((a, b) => b[1] - a[1])[0], after = useMemo(() => { const n = structuredClone(state); n.settings.yearTarget = v; const k = settle(ctx, n); return buildPlan(k.settings, k.plan, runs, today) }, [v, state, runs, today]) // eslint-disable-line
  const peak = (p: typeof plan) => Math.max(...p.weeks.map(w => w.km)), edits = Object.keys(state.plan.overrides).filter(d => d >= today).length
  return <Card title="Year target"><div className="field"><div><b>Distance in {s.year}</b><small>{s.year - 1}: {int(lastYear)} km{best ? `. Best year: ${int(best[1])} km in ${best[0]}` : ''}</small></div><Stepper label="year target" value={v} onChange={setV} step={50} min={100} max={5000} unit="km" /></div>
    {state.plan.rhythm ? <p className="small muted">Your run distances are fixed, so this number is only your goal. The plan adds up to {int(outlook(plan, s, state.plan, runs, today).forecast)} km.</p> : <dl className="change"><div><dt>Average week</dt><dd>{km(s.yearTarget / 52.14)} km<ArrowRight weight="bold" size={14} /><b>{km(v / 52.14)} km</b></dd></div><div><dt>Biggest week</dt><dd>{km(peak(plan))} km<ArrowRight weight="bold" size={14} /><b>{km(peak(after))} km</b></dd></div></dl>}
    <div className="row end">{edits > 0 && <Btn onClick={() => update('Your day changes were cleared', q => { for (const d of Object.keys(q.plan.overrides)) if (d >= today) delete q.plan.overrides[d] })}>Clear {edits} day {edits === 1 ? 'change' : 'changes'}</Btn>}<Btn kind="main" disabled={v === s.yearTarget} onClick={() => update(`Year target is now ${int(v)} km`, q => { q.settings.yearTarget = v })}>Save target</Btn></div></Card>
}

function PauseSheet({ onClose }: { onClose: () => void }) {
  const { state, plan, runs, today, update } = useApp(), s = state.settings
  const [from, setFrom] = useState(today), [to, setTo] = useState(addDays(today, 6)), [half, setHalf] = useState(false), [spread, setSpread] = useState(true)
  const next = useMemo(() => {
    const p = structuredClone(state.plan); p.pauses.push({ from, to })
    const lost = Math.max(0, plan.total - buildPlan(s, p, runs, today).total), after = addDays(to, 15)
    if (spread && !p.climb && lost >= 1 && after <= `${s.year}-12-31`) p.spreads.push(spreadFor(lost, s, after < `${s.year}-01-01` ? `${s.year}-01-01` : after))
    return { p, lost }
  }, [from, to, spread]) // eslint-disable-line
  const fore = outlook(buildPlan(s, next.p, runs, today), s, next.p, runs, today).forecast
  return <Modal title="Pause plan" onClose={onClose} foot={<Btn kind="main" onClick={() => { update('Plan paused', q => { q.plan = next.p }); onClose() }}>Pause {diffDays(from, to) + 1} days</Btn>}>
    <p className="lead">For travel or illness. Runs in these days disappear, your streak is safe, and the two weeks after are gentler.</p>
    <Calendar from={from} to={to} min={today} max={`${s.year}-12-31`} onPick={d => { if (!half || d < from) { setFrom(d); setTo(d); setHalf(true) } else { setTo(d); setHalf(false) } }} />
    <p className="range">{short(from)} to {short(to)}</p>
    {state.plan.climb ? <p className="small muted">The weeks after take up what they can, still in steps of at most 10%.</p> : <div className="field"><div><b>Make up the distance later</b><small>{km(next.lost)} km, spread thinly after your return</small></div><Switch label="Make up the distance later" on={spread} onChange={setSpread} /></div>}
    <dl className="change"><div><dt>Year forecast</dt><dd><b>{km(fore)} km</b></dd></div></dl>
  </Modal>
}
