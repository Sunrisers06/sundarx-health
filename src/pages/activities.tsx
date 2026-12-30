import { useEffect, useMemo, useState } from 'react'
import type { Activity, Sport, Stream } from '../../shared/types.ts'
import { MONTHS, monthOf, short } from '../../shared/dates.ts'
import { BAND, dateOf } from '../../shared/maf.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, Tabs } from '../ui.tsx'
import { HrTrace } from '../charts.tsx'
import { Columns } from '../statcharts.tsx'
import { clock, int, km } from '../format.ts'
import { go } from '../shell.tsx'
import { PageHead } from '../head.tsx'
import { useTracks } from '../tracks.ts'
import { dist, hasWay } from '../picture.ts'
import { Act, HUE } from './today.tsx'
import { SPORT_ICON } from './picture.tsx'
import { YearMap } from '../yearmap.tsx'

const NAMES: [Sport, string, string][] = [['run', 'Runs', 'run'], ['football', 'Football', 'game'], ['walk', 'Walks', 'walk'], ['ride', 'Rides', 'ride'], ['gym', 'Gym', 'session'], ['other', 'Other', 'activity']]
const hours = (sec: number) => `${Math.floor(sec / 3600)}h ${String(Math.round((sec % 3600) / 60)).padStart(2, '0')}m`

/** Everything the watch recorded, not only runs. The address holds a sport or one activity. */
export function Activities({ arg }: { arg: string }) {
  const { data, today, ceil, getStream } = useApp(), all = data.activities, one = all.find(a => String(a.id) === arg), asked = NAMES.find(n => n[0] === arg)?.[0]
  const [sport, setSport] = useState<Sport | 'all'>(asked ?? 'all'), [more, setMore] = useState(30)
  useEffect(() => { if (asked) { setSport(asked); setMore(30) } }, [asked])
  const has = NAMES.filter(([k]) => all.some(a => a.sport === k)), list = useMemo(() => all.filter(a => sport === 'all' || a.sport === sport), [all, sport])
  const a: Activity | undefined = one && (sport === 'all' || one.sport === sport) ? one : list[0], picked = useMemo(() => (a ? [a] : []), [a]), tracks = useTracks(picked)
  const [st, setSt] = useState<{ id: number; s?: Stream; err?: string } | null>(null), [again, setAgain] = useState(0)
  useEffect(() => { if (!a) return; let live = true; setSt(null); getStream(a.id).then(s => live && setSt({ id: a.id, s }), e => live && setSt({ id: a.id, err: e.message })); return () => { live = false } }, [a?.id, again]) // eslint-disable-line
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => { const n = Number(today.slice(0, 4)) * 12 + monthOf(today) - 11 + i, y = Math.floor(n / 12), m = n % 12, key = `${y}-${String(m + 1).padStart(2, '0')}`; return { key, label: MONTHS[m], name: `${MONTHS[m]} ${y}`, xs: list.filter(x => x.start.startsWith(key)) } }), [list, today])
  if (!a) return <><PageHead title="Activities" /><Card><div className="empty"><p>Your activities appear here after the first sync.</p></div></Card></>
  const unit = NAMES.find(n => n[0] === sport)?.[2] ?? 'activity', many = (n: number) => `${int(n)} ${n === 1 ? unit : unit === 'activity' ? 'activities' : `${unit}s`}`, sec = list.reduce((n, x) => n + x.sec, 0), way = list.reduce((n, x) => n + x.km, 0), beats = list.filter(x => x.hr), kcal = list.reduce((n, x) => n + (x.kcal ?? 0), 0), long = Math.max(...list.map(x => x.sec))
  const facts: [string, string, string][] = [['Total', int(list.length), unit === 'activity' ? 'activities' : `${unit}s`], ['Time', hours(sec), ''], ...(way > 1 ? [['Distance', int(way), 'km'] as [string, string, string]] : []), ...(beats.length ? [['Average heart rate', int(beats.reduce((n, x) => n + x.hr! * x.sec, 0) / beats.reduce((n, x) => n + x.sec, 0)), 'bpm'] as [string, string, string]] : []), ...(kcal ? [['Calories', int(kcal), 'kcal'] as [string, string, string]] : []), ['Longest', clock(long), '']]
  const pulse = st?.s?.hr.some(x => x != null)
  return <><PageHead title="Activities"><Tabs label="Sport" value={sport} onChange={v => { setSport(v); setMore(30); go('activities', v === 'all' ? '' : v) }} options={[['all', 'All'], ...has.map(([k, name]): [Sport, string] => [k, name])]} /></PageHead>
    <YearMap sport={sport} />
    <div className="runs">
      <Card className="runlist" title="History" count={list.length}><ul>{list.slice(0, more).map(r => { const I = SPORT_ICON[r.sport]; return <li key={r.id}><button type="button" aria-current={r.id === a.id || undefined} onClick={() => { go('activities', String(r.id)); if (innerWidth < 900) document.querySelector('.rundetail')?.scrollIntoView({ behavior: 'smooth' }) }}>
        <span className="who"><i className={cx('blob', HUE[r.sport])}><I size={20} /></i><span><b>{hasWay(r) ? `${dist(r)} km` : clock(r.sec)}</b><small>{short(dateOf(r))} {dateOf(r).slice(0, 4)}</small></span></span><span className="num"><b>{r.hr ?? '—'}<small> bpm</small></b><small>{clock(r.sec)}</small></span></button></li> })}</ul>
        {list.length > more && <Btn onClick={() => setMore(more + 40)}>Show more</Btn>}</Card>
      <div className="rundetail stack">
        <div className="card"><Act a={a} shape={tracks.get(a.id)?.shape} note={`${short(dateOf(a))} ${dateOf(a).slice(0, 4)}`} onPicture={() => go('today', `${dateOf(a)}.picture`)} /></div>
        <Card title="Heart rate">{!st ? <div className="skeleton" style={{ height: 270 }} /> : st.err ? <div className="empty"><p>{st.err}</p><Btn onClick={() => setAgain(again + 1)}>Try again</Btn></div> : pulse ? <HrTrace s={st.s!} ceil={ceil} band={BAND} /> : <div className="empty small"><p>No heart rate was recorded in this activity.</p></div>}</Card>
        <Card title={sport === 'all' ? 'All activities' : `All ${unit}s`}><dl className="facts">{facts.map(([k, v, u]) => <div key={k}><dt>{k}</dt><dd>{v}{u && <small>{u}</small>}</dd></div>)}</dl></Card>
        <Card title="Past 12 months" side={<span className="muted">{many(months.reduce((n, m) => n + m.xs.length, 0))}</span>}><Columns label={`${sport === 'all' ? 'Activities' : `${unit}s`} in each of the past 12 months`} hue={sport === 'all' ? 'coral' : HUE[sport]} fmt={v => int(v)} items={months.map(m => ({ key: m.key, tick: m.label, v: m.xs.length, title: m.name, rows: [['Count', int(m.xs.length)], ['Time', hours(m.xs.reduce((n, x) => n + x.sec, 0))], ...(m.xs.some(hasWay) ? [['Distance', `${km(m.xs.reduce((n, x) => n + x.km, 0))} km`] as [string, string]] : [])] }))} /></Card>
      </div>
    </div></>
}
