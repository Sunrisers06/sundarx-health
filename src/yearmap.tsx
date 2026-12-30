import { useMemo, useState, type KeyboardEvent } from 'react'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import type { Activity, Sport } from '../shared/types.ts'
import { addDays, DAYS, daysInMonth, iso, monthOf, MONTHS, MONTHS_LONG, short, weekday } from '../shared/dates.ts'
import { dateOf } from '../shared/maf.ts'
import { useApp } from './store.tsx'
import { Card, cx, IconBtn, Modal, useWidth } from './ui.tsx'
import { int, km } from './format.ts'
import { go } from './shell.tsx'

/* Every sport has its own colour and its own shape, because six colours alone look too similar to colour-blind eyes. */
const SPORTS: [Sport, string, string, string][] = [['run', 'Run', 'Runs', 'coral'], ['football', 'Football', 'Football', 'aqua'], ['gym', 'Gym', 'Gym', 'yellow'], ['walk', 'Walk', 'Walks', 'blue'], ['ride', 'Ride', 'Rides', 'green'], ['other', 'Other', 'Other', 'pink']]
const nameOf = (s: Sport) => SPORTS.find(x => x[0] === s)![1], hueOf = (s: Sport) => SPORTS.find(x => x[0] === s)![3]
interface Did { min: number; list: { sport: Sport; min: number; km: number }[] } // the longest sport first

function daysOf(acts: Activity[]) {
  const by = new Map<string, Did>()
  for (const a of acts) {
    if (a.sec < 60) continue
    const d = dateOf(a), x = by.get(d) ?? { min: 0, list: [] }, m = a.sec / 60, s = x.list.find(v => v.sport === a.sport)
    x.min += m; if (s) { s.min += m; s.km += a.km } else x.list.push({ sport: a.sport, min: m, km: a.km })
    by.set(d, x)
  }
  for (const x of by.values()) x.list.sort((a, b) => b.min - a.min)
  return by
}
const Mark = ({ sport, strong = 3 }: { sport: Sport; strong?: number }) => <i className={cx('ym-m', sport, `s${strong}`)} style={{ ['--c' as string]: `var(--${hueOf(sport)}-mark)` }} />
/** What is drawn on a day: the chosen sport, or the longest one with a dot for a second. */
function Cell({ x, sport }: { x: Did | undefined; sport: Sport | 'all' }) {
  if (!x) return null
  const mine = sport === 'all' ? x.list[0] : x.list.find(v => v.sport === sport), min = mine?.min ?? 0, second = sport === 'all' ? x.list[1] : undefined
  if (!mine) return <span className="ym-faint" />
  return <><Mark sport={mine.sport} strong={min >= 45 ? 3 : min >= 25 ? 2 : 1} />{second && <u style={{ ['--c' as string]: `var(--${hueOf(second.sport)}-mark)` }} />}</>
}

/** Every day of a year in one picture. On a phone a month opens large, so a day is easy to tap. */
export function YearMap({ sport = 'all' }: { sport?: Sport | 'all' }) {
  const { data, plan, today } = useApp(), by = useMemo(() => daysOf(data.activities), [data.activities])
  const years = useMemo(() => { const ys = [...by.keys()].map(d => Number(d.slice(0, 4))), now = Number(today.slice(0, 4)), lo = Math.min(now, ...ys), hi = Math.max(now, plan.weeks.length ? Number(plan.weeks[1]?.start.slice(0, 4) ?? now) : now); return { lo, hi } }, [by, plan, today])
  const [asked, setYear] = useState<number | null>(null), year = Math.min(years.hi, Math.max(years.lo, asked ?? Number(today.slice(0, 4)))), [open, setOpen] = useState<number | null>(null), [ref, w] = useWidth<HTMLDivElement>(), phone = w > 0 && w < 620
  const sums = useMemo(() => { const n = new Map<Sport, number>(); let days = 0, min = 0; for (const [d, x] of by) if (d.startsWith(String(year))) { days++; min += x.min; for (const v of x.list) n.set(v.sport, (n.get(v.sport) ?? 0) + 1) } return { n, days, min } }, [by, year])
  const shown = SPORTS.filter(([s]) => sums.n.has(s)), said = (d: string) => {
    const x = by.get(d), p = plan.byDate.get(d), did = x?.list.map(v => `${nameOf(v.sport)} ${Math.round(v.min)} min${v.km >= 0.1 ? `, ${km(v.km)} km` : ''}`)
    return did ?? [d > today ? (p?.km && !p.paused ? `Planned: ${km(p.km)} km` : 'Ahead') : d === today ? 'Nothing recorded yet' : 'Rest']
  }
  const stop = today.startsWith(String(year)) ? today : `${year}-12-31`
  const cell = (d: string) => cx('ym-d', d > today && 'ahead', d === today && 'now', d > today && !!plan.byDate.get(d)?.km && 'plan')
  const grid = (m: number, big?: boolean) => {
    const first = iso(year, m, 1), lead = (weekday(first) + 6) % 7
    return <div className="ym-g">{Array.from({ length: daysInMonth(year, m) }, (_, i) => addDays(first, i)).map((d, i) => { const style = i ? undefined : { gridColumnStart: lead + 1 }, x = by.get(d)
      if (phone && !big) return <span key={d} className={cell(d)} style={style}><Cell x={x} sport={sport} /></span>
      return <button type="button" key={d} className={cell(d)} style={style} disabled={d > today && !big} data-d={d} tabIndex={big || d === stop ? 0 : -1} aria-label={`${short(d)}: ${said(d).join(', ')}`} data-tip={big ? undefined : `${short(d)}\n${said(d).join('\n')}`} onClick={() => { if (d <= today) { setOpen(null); go('today', d === today ? '' : d) } else { setOpen(null); go('plan') } }}><Cell x={x} sport={sport} />{big && <b>{i + 1}</b>}</button> })}</div>
  }
  /** One tab stop for the whole year; the arrow keys walk from day to day. */
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], at = (e.target as HTMLElement).dataset.d; if (!by || !at) return
    const next = e.currentTarget.querySelector<HTMLButtonElement>(`button[data-d="${addDays(at, by)}"]:not(:disabled)`); if (next) { e.preventDefault(); next.focus() }
  }
  const count = (m: number) => { const key = `${year}-${String(m + 1).padStart(2, '0')}`; let n = 0; for (const [d, x] of by) if (d.startsWith(key) && (sport === 'all' || x.list.some(v => v.sport === sport))) n++; return n }
  const step = (n: number) => { const t = year * 12 + open! + n; setYear(Math.floor(t / 12)); setOpen(t % 12) }
  return <Card title="Your year" className="ymap" side={<div className="row tight"><IconBtn label="Year before" disabled={year <= years.lo} onClick={() => setYear(year - 1)}><CaretLeft weight="bold" /></IconBtn><b className="ym-y">{year}</b><IconBtn label="Year after" disabled={year >= years.hi} onClick={() => setYear(year + 1)}><CaretRight weight="bold" /></IconBtn></div>}>
    <div ref={ref} onKeyDown={walk} className={cx('ym', w >= 940 ? 'six' : phone ? 'three' : 'four')}>{w > 0 && MONTHS.map((name, m) => phone
      ? <button type="button" key={m} className="ym-b" aria-label={`${MONTHS_LONG[m]} ${year}, ${count(m)} active days. Open the month`} onClick={() => setOpen(m)}><h3>{name}</h3>{grid(m)}</button>
      : <section key={m} className="ym-b" aria-label={`${MONTHS_LONG[m]} ${year}, ${count(m)} active days`}><h3>{name}<small>{count(m) || ''}</small></h3>{grid(m)}</section>)}</div>
    <footer className="ym-f">{sums.days ? <><ul className="ym-l">{shown.map(([s, , many]) => <li key={s} className={cx(sport !== 'all' && sport !== s && 'dim')}><Mark sport={s} />{many}<b>{sums.n.get(s)}</b></li>)}</ul><p className="muted">{int(sums.days)} active days, {int(sums.min / 60)} hours. A stronger colour is a longer day{sport === 'all' && shown.length > 1 ? ', and a small dot is a second sport' : ''}.</p></> : <p className="muted">{year > Number(today.slice(0, 4)) ? 'This year has not started yet. Marked days are planned runs.' : 'Nothing was recorded in this year.'}</p>}</footer>
    {open != null && <Modal title={`${MONTHS_LONG[open]} ${year}`} onClose={() => setOpen(null)} foot={<><IconBtn label="Month before" disabled={year <= years.lo && open === 0} onClick={() => step(-1)}><CaretLeft weight="bold" /></IconBtn><p className="ym-n">{count(open)} active {count(open) === 1 ? 'day' : 'days'}</p><IconBtn label="Month after" disabled={year >= years.hi && open === 11} onClick={() => step(1)}><CaretRight weight="bold" /></IconBtn></>}>
      <div className="ym big" onKeyDown={walk}><div className="ym-w">{[1, 2, 3, 4, 5, 6, 0].map(d => <span key={d}>{DAYS[d]}</span>)}</div>{grid(open, true)}</div><ul className="ym-l">{SPORTS.filter(([s]) => [...by].some(([d, x]) => d.startsWith(`${year}-${String(open + 1).padStart(2, '0')}`) && monthOf(d) === open && x.list.some(v => v.sport === s))).map(([s, , many]) => <li key={s}><Mark sport={s} />{many}</li>)}</ul></Modal>}
  </Card>
}
