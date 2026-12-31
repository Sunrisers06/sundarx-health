import { useMemo, useState } from 'react'
import { BatteryMedium, Heartbeat, Moon, Pulse, Scales, Lightning } from '@phosphor-icons/react'
import { addDays, range, short } from '../../shared/dates.ts'
import { hm, normal, quantile, type DayKey } from '../../shared/recovery.ts'
import { useApp } from '../store.tsx'
import { Card, Tabs, cx } from '../ui.tsx'
import { RangeLine, SleepBars } from '../charts.tsx'
import { int, km } from '../format.ts'
import { AddSleep } from '../sleepadd.tsx'
import { PageHead } from '../head.tsx'

export function Health(_: { arg: string }) {
  const { data, today, state } = useApp(), [n, setN] = useState<'30' | '90' | '365'>('30')
  const by = useMemo(() => new Map(data.days.map(d => [d.d, d])), [data.days]), from = addDays(today, -(Number(n) - 1))
  const series = (k: DayKey) => range(from, today).map(d => ({ d, v: by.get(d)?.[k] ?? null }))
  const nights = range(addDays(today, -29), today).map(d => ({ d, v: by.get(d)?.sleep ?? null })), slept = nights.map(x => x.v).filter((v): v is number => v != null)
  const last = data.days.findLast(d => d.sleep), stages = last ? ([['Deep', last.deep, 'blue'], ['REM', last.rem, 'pink'], ['Light', last.light, 'aqua'], ['Awake', last.awake, 'yellow']] as const).filter(x => x[1]) : []
  const cards: { k: DayKey; name: string; icon: typeof Moon; hue: string; fmt: (v: number) => string; good: 'high' | 'low'; whole?: boolean }[] = [
    { k: 'hrv', name: 'HRV', icon: Pulse, hue: 'aqua', fmt: v => `${int(v)} ms`, good: 'high' }, { k: 'rhr', name: 'Resting heart rate', icon: Heartbeat, hue: 'coral', fmt: v => `${int(v)} bpm`, good: 'low' },
    { k: 'bbMax', name: 'Body Battery, daily high', icon: BatteryMedium, hue: 'green', fmt: v => int(v), good: 'high', whole: true }, { k: 'stress', name: 'Stress', icon: Lightning, hue: 'yellow', fmt: v => int(v), good: 'low', whole: true }]
  const kgs = data.days.filter(d => d.kg)
  return <><PageHead title="Health"><Tabs label="Period" value={n} onChange={setN} options={[['30', '30 days'], ['90', '90 days'], ['365', '1 year']]} /></PageHead>
    <div className="health">
      <Card title="Sleep, past 30 nights" icon={<Moon />} className="sleepcard" side={<><span className="muted">goal {state.settings.sleepGoal} h</span><AddSleep /></>}>
        {slept.length ? <SleepBars nights={nights} goal={state.settings.sleepGoal} /> : <div className="empty"><p>Wear your watch when you sleep, or add the times yourself.</p></div>}
        <dl className="facts"><div><dt>Usual night</dt><dd>{slept.length ? hm(quantile(slept, 0.5)) : '—'}</dd></div><div><dt>Nights recorded</dt><dd>{slept.length}<small>of 30</small></dd></div><div><dt>Nights at goal</dt><dd>{slept.filter(v => v >= state.settings.sleepGoal * 3600).length}</dd></div></dl></Card>
      <Card title="Latest night" icon={<Moon />} className="nightcard">{last ? <><p className="hero">{hm(last.sleep!)}</p><p className="muted">{[last.score ? `Garmin sleep score ${last.score}` : '', last.own ? (last.score ? 'with sleep you added' : 'Added by you') : ''].filter(Boolean).join(', ')}</p><div className="share tall">{stages.map(([l, v, c]) => <i key={l} className={c} style={{ flexGrow: v }} data-tip={`${hm(v!)}\n${l}`} />)}</div><ul className="legend col">{stages.map(([l, v, c]) => <li key={l}><u className={cx('k', c)} />{l}<b>{hm(v!)}</b></li>)}</ul></> : <div className="empty"><p>No night recorded yet.</p></div>}</Card>
      {cards.map(c => { const nr = normal(data.days, c.k, today), l = data.days.findLast(d => d[c.k] != null && !(c.whole && d.d === today)), v = l?.[c.k], fresh = l && l.d >= addDays(today, -3), off = !!nr && v != null && fresh && (c.good === 'high' ? v < nr.lo : v > nr.hi)
        return <Card key={c.k} title={c.name} icon={<c.icon />} side={v != null ? <span className={cx('tag', off ? 'over' : 'good')}>{fresh ? (off ? 'Outside usual' : 'Usual') : 'Old reading'}</span> : null}><p className="metric">{v != null ? c.fmt(v) : '—'}{c.whole && l && <small>{short(l.d)}</small>}{nr && <small>usual {c.fmt(nr.lo).split(' ')[0]}–{c.fmt(nr.hi)}</small>}</p><RangeLine pts={series(c.k)} normal={nr} hue={c.hue} fmt={c.fmt} maxGap={n === '30' ? 4 : 10} /></Card> })}
      <Card title="Weight, past year" icon={<Scales />} className="wide"><p className="metric">{kgs.length ? `${km(kgs.at(-1)!.kg!)} kg` : '—'}{kgs.length > 0 && <small>{kgs.length} readings</small>}</p><RangeLine pts={range(addDays(today, -364), today).map(d => ({ d, v: by.get(d)?.kg ?? null }))} normal={null} hue="blue" fmt={v => `${km(v)} kg`} maxGap={120} /></Card>
    </div><p className="note">The shaded band is the middle half of your own past 60 days. This page is for training decisions, not medical advice.</p></>
}
