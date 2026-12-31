import { useMemo, useState, type ReactNode } from 'react'
import { addDays, DAYS, DAYS_LONG, diffDays, iso, MONTHS, short, weekStart } from '../../shared/dates.ts'
import { BODY, bodyOf, bodyRows, byWeekday, compare, latest, LEAST, smooth, topDay, type BodyId, type BodyMetric, type BodyRow, type By } from '../../shared/body.ts'
import { hm } from '../../shared/recovery.ts'
import type { Day } from '../../shared/types.ts'
import { useApp } from '../store.tsx'
import { Card, Tabs } from '../ui.tsx'
import { clock, int, km, pace } from '../format.ts'
import { Columns, dateLong, Stack, TimeChart, type Panel } from '../statcharts.tsx'
import { Key, monthName, None, Tile } from '../statparts.tsx'

/* Body, Sleep and Movement on the Statistics page: every daily number Garmin gives, runs or not. */
type Span = '30' | '90' | '365' | 'all'
const SPANS: [Span, string][] = [['30', '30 days'], ['90', '3 months'], ['365', '1 year'], ['all', 'All']]
type Bar = (side?: ReactNode) => ReactNode

const at24 = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
const say = (m: BodyMetric, v: number) => (m.fmt === 'time' ? hm(v) : m.fmt === 'clock' ? at24(v) : m.fmt === 'race' ? clock(v) : m.fmt === 'pace' ? pace(v) : m.fmt === 'one' ? km(v) : int(v))
/** Times where less is better are drawn upside down, so a line that climbs is always good news. */
const fast = (m: BodyMetric) => m.fmt === 'race' || m.fmt === 'pace'
const full = (m: BodyMetric, v: number) => `${say(m, v)}${m.unit && m.fmt !== 'time' ? ` ${m.unit}` : ''}`
/** Times are drawn in hours, so the lines of the scale fall on whole ones. */
const draw = (m: BodyMetric, v: number | null | undefined) => (v == null ? null : m.fmt === 'time' ? v / 3600 : v), axis = (m: BodyMetric) => (v: number) => (m.fmt === 'time' ? `${km(v)} h` : m.fmt === 'clock' ? at24(v) : fast(m) ? say(m, v).replace(/^(\d+:\d\d):00$/, '$1') : km(v))
const told = (m: BodyMetric) => (v: number) => full(m, m.fmt === 'time' ? v * 3600 : v)
const rowName = (by: By) => (r: BodyRow) => (by === 'day' ? dateLong(r.from) : by === 'week' ? `${short(r.from)} to ${dateLong(r.to)}` : by === 'month' ? monthName(r.from) : r.key)

function useSpan(has?: (d: Day) => boolean) {
  const { data, today } = useApp(), [span, setSpan] = useState<Span>('90'), first = (has ? data.days.find(has) : data.days[0])?.d ?? today
  const wide = span === 'all' ? first : addDays(today, -(Number(span) - 1)), from = wide < first ? first : wide
  // One point a day up to three months, a week in a year, a month over many years.
  const by: By = span === '30' || span === '90' ? 'day' : span === '365' || diffDays(from, today) < 200 ? 'week' : 'month'
  return { days: data.days, today, from, by, span, pick: <Tabs label="Period" value={span} onChange={setSpan} options={SPANS} /> }
}
type Look = ReturnType<typeof useSpan>

const Latest = ({ id, name, none = '' }: { id: BodyId; name?: string; none?: string }) => {
  const { data, today } = useApp(), m = bodyOf(id), x = useMemo(() => latest(data.days, id, today), [data.days, id, today]), old = x && x.d < addDays(today, m.whole ? -1 : 0)
  const usual = x?.lo != null && x.hi != null ? (say(m, x.lo) === say(m, x.hi) ? `usually ${say(m, x.lo)}` : `usually ${say(m, x.lo)}–${say(m, x.hi)}`) : ''
  return <Tile name={name ?? m.name} value={x ? say(m, x.v) : '—'} unit={m.fmt === 'time' ? undefined : m.unit} word={!x ? none : m.rare || (old && x.d < addDays(today, -3)) ? dateLong(x.d) : usual} tip={`${m.name}\n${m.tip}${x ? `. Reading of ${dateLong(x.d)}${usual && !m.rare ? '. Usual = the middle half of the 60 days before' : ''}` : ''}`} />
}
/** "average 55 bpm, 2 lower than the 90 days before" */
function Head({ l, id }: { l: Look; id: BodyId }) {
  const m = bodyOf(id), c = useMemo(() => compare(l.days, id, l.from, l.today), [l.days, id, l.from, l.today])
  if (c.now == null) return null
  const gap = c.was == null || l.span === 'all' ? null : c.now - c.was, size = gap == null ? '' : m.fmt === 'clock' ? `${Math.round(Math.abs(gap))} min` : m.fmt === 'time' ? `${Math.round(Math.abs(gap) / 60)} min` : fast(m) ? (Math.abs(gap) < 59.5 ? `${Math.round(Math.abs(gap))} s` : `${clock(Math.abs(gap))} min`) : m.fmt === 'one' || Math.abs(gap) < 10 ? km(Math.abs(gap)) : int(Math.abs(gap))
  const word = gap == null ? '' : /^0( min| s)?$/.test(size) ? 'same as before' : `${size} ${m.fmt === 'clock' ? (gap > 0 ? 'later' : 'earlier') : fast(m) ? (gap > 0 ? 'slower' : 'faster') : m.fmt === 'time' ? (gap > 0 ? 'more' : 'less') : gap > 0 ? 'higher' : 'lower'} than before`
  return <p className="metric" data-tip={`${m.name}\n${m.tip}${gap == null ? '' : `. Compared with the ${l.span === '365' ? 'year' : `${l.span} days`} before`}`} tabIndex={0}>{say(m, c.now)}{m.unit && m.fmt !== 'time' && <small>{m.unit}</small>}<small>average{word && `, ${word}`}</small></p>
}
/** One card with one to three lines on the same scale. In three months the days are dots and the line is their 7-day average. */
function Lines({ l, title, of, also, zero, refs, className = 's6 fill' }: { refs?: Panel['refs']; l: Look; title?: string; of: [BodyId, string, string?][]; also?: { title: string; of: [BodyId, string, string?][] }; zero?: boolean; className?: string }) {
  const c = useMemo(() => {
    const ids = [...of, ...(also?.of ?? [])].map(x => x[0]), rows = bodyRows(l.days, ids, l.by, l.from, l.today), dots = l.span === '90' && l.by === 'day'
    const panel = (xs: [BodyId, string, string?][], h: number, title?: string): Panel => { const m = bodyOf(xs[0][0]); return { h, title, zero, refs, fmt: axis(m), pace: m.fmt === 'clock' || fast(m), invert: fast(m), series: xs.flatMap(([id, hue, name]) => {
      const q = bodyOf(id), v = rows.map(r => draw(q, r.v[id])), fmt = told(q), n = name ?? q.name
      return dots && !q.rare ? [{ name: n, hue, pts: v.flatMap((y, i) => (y == null ? [] : [{ i, v: y }])), fmt }, { name: ids.length > 1 ? `${n}, 7 days` : '7-day average', hue, v: smooth(v), gap: 3, fmt }] : [{ name: n, hue, v, gap: q.rare ? 400 : l.by === 'day' ? 3 : 1, fmt }]
    }) } }
    const by = new Map(rows.map(r => [r.from, r])), any = (xs: [BodyId, string, string?][]) => xs.some(([id]) => rows.filter(r => r.v[id] != null).length > 1)
    return { dates: rows.map(r => r.from), when: (d: string) => rowName(l.by)(by.get(d)!), any: any(of), panels: [panel(of, 170), ...(also && any(also.of) ? [panel(also.of, 130, also.title)] : [])] }
  }, [l.days, l.by, l.from, l.today, l.span]) // eslint-disable-line
  const m = bodyOf(of[0][0]), name = title ?? m.name, last = useMemo(() => latest(l.days, m.id, l.today), [l.days, m.id, l.today]), keys = [...of, ...(also?.of ?? [])]
  return <Card title={name} className={className} side={keys.length > 1 && <Key items={keys.map(([id, hue, n]): [string, string] => [hue, n ?? bodyOf(id).name])} />}><Head l={l} id={of[0][0]} />
    {c.any ? <TimeChart dates={c.dates} panels={c.panels} when={c.when} label={name} none="Not enough readings in this period." /> : <None>Not enough readings in this period.{last && last.d < l.from && ` The last one was ${full(m, last.v)} on ${dateLong(last.d)}.`}</None>}</Card>
}
const tickOf = (by: By, rows: BodyRow[]) => (r: BodyRow, i: number) => { const m = Number(r.from.slice(5, 7)) - 1; return by === 'month' ? (m === 0 ? r.from.slice(0, 4) : MONTHS[m]) : by === 'day' && rows.length <= 45 ? short(r.from) : i > 0 && rows[i - 1].from.slice(5, 7) !== r.from.slice(5, 7) ? MONTHS[m] : undefined }
const useRows = (l: Look, ids: BodyId[]) => useMemo(() => bodyRows(l.days, ids, l.by, l.from, l.today), [l.days, l.by, l.from, l.today]) // eslint-disable-line
/** Bars in parts, one bar a day, week or month, always as an average per day. */
function Parts({ l, title, of, total, aim, aimName, className = 's6 fill', scale = 1, unit, note, side }: { note?: string; side?: string; l: Look; title: string; of: [BodyId, string, string][]; total?: BodyId; aim?: number; aimName?: string; className?: string; scale?: number; unit?: string }) {
  const rows = useRows(l, [...of.map(x => x[0]), ...(total ? [total] : [])]), m = bodyOf(of[0][0]), time = m.fmt === 'time', tick = tickOf(l.by, rows), name = rowName(l.by), t = total && bodyOf(total)
  const u = unit ?? m.unit
  return <Card title={title} className={className} side={<>{side && <span className="muted small">{side}</span>}<Key items={of.map(x => [x[1], x[2]])} /></>}>{total && scale === 1 && <Head l={l} id={total} />}
    <Stack label={title} h={total && scale === 1 ? 170 : note ? 190 : 214} hues={of.map(x => x[1])} names={of.map(x => x[2])} fmt={v => (time ? (Number.isInteger(v) ? `${v} h` : hm(v * 3600)) : int(v))} aim={aim} aimName={aimName}
      items={rows.map((r, i) => ({ key: r.key, title: name(r), tick: tick(r, i), parts: of.map(([id]) => (draw(bodyOf(id), r.v[id]) ?? 0) * scale), rows: t && r.v[t.id] != null ? [['Total', time ? hm(r.v[t.id]!) : `${int(r.v[t.id]! * scale)} ${u}`]] : undefined }))} />{note && <p className="stnote">{note}</p>}</Card>
}
const Best = ({ name, id, low }: { name: string; id: BodyId; low?: boolean }) => { const { data, today } = useApp(), m = bodyOf(id), x = useMemo(() => topDay(data.days, id, today, low), [data.days, id, today, low]); return x && <section className="card" data-tip={`${name}\n${m.tip}`} tabIndex={0}><span>{name}</span><b>{full(m, x.v)}</b><small>{dateLong(x.d)}</small></section> }
const Since = ({ l, children }: { l: Look; children?: ReactNode }) => <p className="stnote">{children}{children && ' '}{l.by !== 'day' && `Each point is the daily average of a ${l.by}, shown from ${LEAST[l.by]} days with a reading. `}Your health history starts on {dateLong(l.days[0].d)}. The values are Garmin’s own estimates, not medical advice.</p>
const Nothing = () => <Card><None>Wear your watch day and night, and sync. Your health numbers appear here.</None></Card>
/** Names of numbers the watch never gave, so an empty place is explained once. */
const Missing = ({ l, ids }: { l: Look; ids: BodyId[] }) => { const none = useMemo(() => ids.filter(id => !latest(l.days, id, l.today)), [l.days, l.today]); return none.length > 0 && <p className="stnote">Not recorded by your watch so far: {none.map(id => bodyOf(id).name).join(', ')}.</p> } // eslint-disable-line

export function BodyTab({ bar }: { bar: Bar }) {
  const l = useSpan()
  if (!l.days.length) return <>{bar()}<Nothing /></>
  return <>{bar(l.pick)}<div className="stg">
    <div className="sttiles"><Latest id="rhr" /><Latest id="hrv" /><Latest id="vo2" /><Latest id="fitAge" /><Latest id="bbMax" /><Latest id="stress" /><Latest id="resp" /><Latest id="spo2" /></div>
    <Lines l={l} of={[['rhr', 'coral']]} /><Lines l={l} title="HRV at night" of={[['hrv', 'aqua', 'Average'], ['hrvHigh', 'blue', 'Best 5 minutes']]} />
    <Lines l={l} of={[['vo2', 'blue']]} /><Lines l={l} of={[['fitAge', 'pink']]} />
    <Lines l={l} title="Body Battery" of={[['bbMax', 'green', 'Highest'], ['bbMin', 'coral', 'Lowest']]} also={{ title: 'Points a day', of: [['bbUp', 'blue', 'Charged'], ['bbDown', 'yellow', 'Drained']] }} className="" />
    <Lines l={l} of={[['stress', 'yellow']]} /><Parts l={l} title="Time in stress" note="Sport and time without a reading are left out, so a day does not add up to 24 hours." of={[['calm', 'blue', 'Rest'], ['low', 'aqua', 'Low'], ['mid', 'yellow', 'Medium'], ['high', 'coral', 'High']]} />
    <Lines l={l} title="Heart rate through the day" of={[['hrMax', 'coral', 'Highest'], ['hrMin', 'blue', 'Lowest']]} /><Lines l={l} title="Breathing" of={[['resp', 'aqua', 'Average'], ['respMax', 'yellow', 'Fastest'], ['respMin', 'blue', 'Slowest']]} />
    <Lines l={l} title="Blood oxygen" of={[['spo2', 'blue', 'Average'], ['spo2Min', 'coral', 'Lowest']]} /><Lines l={l} of={[['kg', 'green']]} />
    <Missing l={l} ids={['rhr', 'hrv', 'vo2', 'fitAge', 'bbMax', 'stress', 'resp', 'spo2', 'kg']} /><Since l={l} />
  </div></>
}

export function SleepTab({ bar }: { bar: Bar }) {
  const l = useSpan(), { state } = useApp(), goal = state.settings.sleepGoal, nights = useMemo(() => l.days.filter(d => d.d >= l.from && d.sleep), [l.days, l.from]), week = useMemo(() => byWeekday(l.days, 'sleep', l.from, l.today), [l.days, l.from, l.today])
  if (!l.days.some(d => d.sleep)) return <>{bar()}<Nothing /></>
  const met = nights.filter(d => d.sleep! >= goal * 3600).length, all = diffDays(l.from, l.today) + 1
  return <>{bar(l.pick)}<div className="stg">
    <div className="sttiles"><Latest id="sleep" name="Latest night" /><Latest id="score" /><Latest id="bed" /><Latest id="up" /><Latest id="deep" /><Latest id="rem" />
      <Tile name="Nights recorded" value={int(nights.length)} unit={`of ${int(all)}`} word={`${Math.round((nights.length / all) * 100)}% of this period`} tip={'Nights recorded\nNights in this period with a sleep time, from your watch or added by you'} />
      <Tile name="Nights at your goal" value={int(met)} word={nights.length ? `${Math.round((met / nights.length) * 100)}% of recorded nights` : ''} tip={`Nights at your goal\n${goal} hours or more. Change the goal in Settings`} /></div>
    <Parts l={l} title="Sleep and its stages" className="" total="sleep" aim={goal} aimName={`Goal ${goal} h`} of={[['deep', 'blue', 'Deep'], ['rem', 'pink', 'REM'], ['light', 'aqua', 'Light']]} />
    <Lines l={l} of={[['score', 'coral']]} /><Lines l={l} title="Bedtime and waking" of={[['bed', 'blue', 'Fell asleep'], ['up', 'yellow', 'Woke up']]} />
    <Card title="By day of the week" className="s6 fill" side={<span className="muted small">the morning you woke up</span>}><Columns h={214} hue="blue" label="Sleep by day of the week" fmt={v => `${km(v)} h`} items={week.map(x => ({ key: String(x.w), v: (x.v ?? 0) / 3600, tick: DAYS[x.w], title: DAYS_LONG[x.w], rows: [['Sleep', x.v == null ? '—' : hm(x.v)], ['Nights', String(x.n)]] }))} /></Card>
    <Lines l={l} title="Time awake at night" of={[['awake', 'yellow', 'Awake']]} zero />
    <Lines l={l} title="Sleep against need" of={[['sleep', 'blue', 'Slept'], ['need', 'coral', 'Needed']]} /><Lines l={l} of={[['wakes', 'pink']]} zero />
    <Lines l={l} of={[['sleepHr', 'coral']]} /><Lines l={l} of={[['sleepStress', 'yellow']]} />
    <Lines l={l} of={[['sleepResp', 'aqua']]} /><Lines l={l} of={[['sleepSpo2', 'blue']]} />
    <Missing l={l} ids={['score', 'sleepHr', 'sleepStress', 'sleepResp', 'sleepSpo2']} /><Since l={l} />
  </div></>
}

export function MoveTab({ bar }: { bar: Bar }) {
  const l = useSpan(), rows = useRows(l, ['steps']), week = useMemo(() => byWeekday(l.days, 'steps', l.from, l.today), [l.days, l.from, l.today])
  const goals = useMemo(() => { const g = Map.groupBy(l.days.filter(d => d.stepGoal && d.d < l.today), d => (l.by === 'day' ? d.d : l.by === 'week' ? weekStart(d.d) : d.d.slice(0, 7))); return rows.map(r => { const xs = g.get(r.key) ?? []; return xs.length ? xs.reduce((n, d) => n + d.stepGoal!, 0) / xs.length : NaN }) }, [l.days, rows]) // eslint-disable-line
  if (!l.days.some(d => d.steps)) return <>{bar()}<Nothing /></>
  const mine = l.days.filter(d => d.d >= l.from && d.d < l.today && d.steps != null && d.stepGoal), met = mine.filter(d => d.steps! >= d.stepGoal!).length, tick = tickOf(l.by, rows), name = rowName(l.by), weekly = l.by !== 'day', aim = l.days.findLast(d => d.imGoal)?.imGoal
  return <>{bar(l.pick)}<div className="stg">
    <div className="sttiles"><Latest id="steps" name="Steps, last full day" /><Latest id="walked" /><Latest id="floors" /><Latest id="kAct" /><Latest id="kAll" /><Latest id="im" />
      <Tile name="Days at step goal" value={int(met)} unit={`of ${int(mine.length)}`} word={mine.length ? `${Math.round((met / mine.length) * 100)}% of this period` : ''} tip={'Days at step goal\nCounted against the goal your watch had on each day'} />
      <Tile name="Steps in this period" value={int(mine.reduce((n, d) => n + d.steps!, 0))} word={`${int(mine.reduce((n, d) => n + (d.walked ?? 0), 0) / 1000)} km on foot`} tip={'Steps in this period\nRuns included, without today'} /></div>
    <Card title={weekly ? `Steps a day, by ${l.by}` : 'Steps a day'} side={goals.some(g => g > 0) && <span className="muted small">dashed line: your goal</span>}><Head l={l} id="steps" />
      <Columns label="Steps" fmt={v => (v >= 1000 ? `${km(v / 1000)}k` : int(v))} need={goals.some(g => g > 0) ? goals : undefined} items={rows.map((r, i) => ({ key: r.key, v: r.v.steps ?? 0, tick: tick(r, i), title: name(r), rows: [['Steps', r.v.steps == null ? '—' : int(r.v.steps)], ...(goals[i] > 0 ? [['Goal', int(goals[i])] as [string, string]] : [])] }))} /></Card>
    <Lines l={l} of={[['walked', 'blue']]} zero /><Lines l={l} of={[['floors', 'aqua']]} zero />
    <Parts l={l} title="Calories a day" total="kAll" of={[['kRest', 'blue', 'Resting'], ['kAct', 'coral', 'Active']]} />
    <Parts l={l} title={weekly ? 'Intensity minutes a week' : 'Intensity minutes a day'} total="im" scale={weekly ? 7 : 1} aim={weekly ? aim : undefined} side={weekly && aim ? `dashed line: goal ${aim}` : undefined} of={[['mod', 'aqua', 'Moderate'], ['vig', 'coral', 'Vigorous']]} />
    <Card title="Steps by day of the week" className="s6 fill"><Columns h={214} hue="green" label="Steps by day of the week" fmt={v => (v >= 1000 ? `${km(v / 1000)}k` : int(v))} items={week.map(x => ({ key: String(x.w), v: x.v ?? 0, tick: DAYS[x.w], title: DAYS_LONG[x.w], rows: [['Steps', x.v == null ? '—' : int(x.v)], ['Days', String(x.n)]] }))} /></Card>
    <Lines l={l} of={[['kAct', 'coral']]} zero />
    <div className="streclist"><Best name="Most steps" id="steps" /><Best name="Most floors" id="floors" /><Best name="Most active calories" id="kAct" /><Best name="Most intensity minutes" id="im" /></div>
    <Missing l={l} ids={['steps', 'floors', 'kAct', 'im']} /><Since l={l}>Vigorous minutes count twice in the total, as in Garmin Connect. The best days are of all time.</Since>
  </div></>
}

const hasTraining = (d: Day) => d.ready != null || d.load != null || d.p5 != null || d.ltHr != null
/** Garmin's own training numbers. They come from the export of all your data, not from the daily update. */
export function TrainTab({ bar }: { bar: Bar }) {
  const l = useSpan(hasTraining), last = useMemo(() => l.days.findLast(hasTraining)?.d, [l.days])
  if (!last) return <>{bar()}<Card><None>Garmin gives training readiness, training load, race times and lactate threshold only in the export of all your data. Put that zip into the data folder on your computer and run npm run backup.</None></Card></>
  return <>{bar(l.pick)}<div className="stg">
    {last < addDays(l.today, -7) && <p className="banner">These numbers end on {dateLong(last)}. A newer export from Garmin brings them up to date.</p>}
    <div className="sttiles"><Latest id="ready" /><Latest id="load" /><Latest id="ratio" /><Latest id="ltHr" /><Latest id="p5" name="5 km race" /><Latest id="p10" name="10 km race" /><Latest id="p21" /><Latest id="ltPace" /></div>
    <Lines l={l} of={[['ready', 'green']]} className="" />
    <Lines l={l} title="Training load, by Garmin" of={[['load', 'coral', 'Acute'], ['loadLong', 'blue', 'Chronic']]} zero /><Lines l={l} of={[['ratio', 'yellow']]} zero refs={[{ v: 0.8, text: '0.8' }, { v: 1.4, text: 'Optimal up to 1.4' }]} />
    <Lines l={l} title="5 km race time" of={[['p5', 'coral']]} /><Lines l={l} title="10 km race time" of={[['p10', 'blue']]} />
    <Lines l={l} title="Half marathon time" of={[['p21', 'aqua']]} /><Lines l={l} title="Marathon time" of={[['p42', 'pink']]} />
    <Lines l={l} of={[['ltHr', 'coral']]} /><Lines l={l} of={[['ltPace', 'blue']]} />
    <p className="stnote">Garmin leaves these numbers out of the daily update, so they come from your export and end on {dateLong(last)}. For newer ones, ask Garmin for a new export, put the zip into the data folder on your computer and run npm run backup. Times and paces are drawn upside down: up is faster. The race times are Garmin’s guesses; the ones under Fitness are worked out by this app from your runs.</p>
  </div></>
}

/** Every health number in rows, newest first. */
export function BodyTable() {
  const { data, today } = useApp(), [by, setBy] = useState<By>('month'), [period, setPeriod] = useState('12'), first = data.days[0]?.d ?? today, years = [...new Set(data.days.map(d => d.d.slice(0, 4)))].reverse(), recent = { day: 31, week: 12, month: 12, year: 0 }[by]
  const { rows, cols } = useMemo(() => {
    const y = by !== 'year' && by !== 'day' && period.length === 4 ? period : '', now = Number(today.slice(0, 4)), start = by === 'day' ? addDays(today, -30) : by === 'year' || period === 'all' ? first : y ? `${y}-01-01` : by === 'week' ? weekStart(addDays(today, -77)) : iso(now, Number(today.slice(5, 7)) - 12, 1)
    const all = bodyRows(data.days, BODY.map(m => m.id), by, start, today).filter(r => !y || r.from <= `${y}-12-31`).reverse()
    return { rows: all, cols: BODY.filter(m => all.some(r => r.v[m.id] != null)) }
  }, [data.days, by, period, today, first])
  const name = (r: BodyRow) => (by === 'month' ? `${MONTHS[Number(r.from.slice(5, 7)) - 1]} ${r.from.slice(0, 4)}` : by === 'week' ? `${short(r.from)} – ${short(r.to)}` : by === 'day' ? short(r.from) : r.key)
  return <Card title="All health numbers" side={<><Tabs label="Rows" value={by} onChange={setBy} options={[['day', 'Days'], ['week', 'Weeks'], ['month', 'Months'], ['year', 'Years']]} />{(by === 'week' || by === 'month') && <select className="stsel" aria-label="Period" value={period} onChange={e => setPeriod(e.target.value)}><option value="12">Last {recent} {by}s</option>{years.map(y => <option key={y} value={y}>{y}</option>)}<option value="all">All</option></select>}</>}>
    {cols.length ? <div className="stscroll" tabIndex={0} aria-label="Table, scrolls sideways"><table className="sttable"><thead><tr><th>{by === 'day' ? 'Day' : by === 'week' ? 'Week' : by === 'month' ? 'Month' : 'Year'}</th>{cols.map(m => <th key={m.id} data-tip={`${m.name}\n${m.tip}`}>{m.name}{m.unit && m.fmt !== 'time' && <small>{m.unit}</small>}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.key} className={r.n ? '' : 'zero'}><th>{name(r)}</th>{cols.map(m => <td key={m.id}>{r.v[m.id] == null ? '—' : say(m, r.v[m.id]!)}</td>)}</tr>)}</tbody></table></div> : <None>No health numbers in this period.</None>}
    {by !== 'day' && <p className="stnote" style={{ marginTop: 34 }}>Averages per day. A {by} needs {LEAST[by]} days with a reading.</p>}</Card>
}
