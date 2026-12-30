import { useEffect, useMemo, useState } from 'react'
import { ImageSquare } from '@phosphor-icons/react'
import type { Stream } from '../../shared/types.ts'
import { addDays, monthOf, MONTHS, short } from '../../shared/dates.ts'
import { BAND, dateOf, isUnder, mafPace, split } from '../../shared/maf.ts'
import { useApp } from '../store.tsx'
import { Card, cx, Tabs, Btn } from '../ui.tsx'
import { HrTrace, RangeLine } from '../charts.tsx'
import { clock, int, km, pace } from '../format.ts'
import { go } from '../shell.tsx'
import { PageHead } from '../head.tsx'
import { UnderTag } from './today.tsx'
import { FeelRow, ScoreCard } from '../track.tsx'
import { RouteCard } from '../routes.tsx'
import { ShoePick } from './tracking.tsx'

function splits(s: Stream) {
  const out: { k: number; sec: number; hr: number | null }[] = []
  let i0 = 0
  for (let k = 1; ; k++) {
    const i = s.dist.findIndex(d => d >= k * 1000)
    if (i < 0) break
    const hr = s.hr.slice(i0, i + 1).filter((x): x is number => x != null)
    out.push({ k, sec: s.t[i] - s.t[i0], hr: hr.length ? hr.reduce((a, b) => a + b, 0) / hr.length : null }); i0 = i
  }
  return out
}
export function Runs({ arg }: { arg: string }) {
  const { runs, ceil, today, getStream } = useApp()
  const [filter, setFilter] = useState<'all' | 'under' | 'over' | 'long'>('all'), [more, setMore] = useState(30)
  const shown = useMemo(() => runs.filter(r => filter === 'all' || (filter === 'under' ? isUnder(r, ceil) === true : filter === 'over' ? isUnder(r, ceil) === false : r.km >= 8)), [runs, filter, ceil])
  const run = runs.find(r => String(r.id) === arg) ?? runs[0]
  const [st, setSt] = useState<{ id: number; s?: Stream; err?: string } | null>(null), [again, setAgain] = useState(0)
  useEffect(() => { if (!run) return; let live = true; setSt(null); getStream(run.id).then(s => live && setSt({ id: run.id, s }), e => live && setSt({ id: run.id, err: e.message })); return () => { live = false } }, [run?.id, again]) // eslint-disable-line
  const months = useMemo(() => Array.from({ length: 13 }, (_, i) => addDays(today, -30 * (12 - i))).map(d => ({ d, v: mafPace(runs.filter(r => dateOf(r) > addDays(d, -30) && dateOf(r) <= d), ceil, 900) })), [runs, ceil, today])
  if (!run) return <><PageHead title="Runs" /><Card><div className="empty"><p>Your runs appear here after the first sync.</p></div></Card></>
  const p = split(run, ceil), sp = st?.s ? splits(st.s) : [], slow = Math.max(...sp.map(x => x.sec), 1)
  return <><PageHead title="Runs"><Tabs label="Show" value={filter} onChange={v => { setFilter(v); setMore(30) }} options={[['all', 'All'], ['under', 'Under ceiling'], ['over', 'Went over'], ['long', '8 km +']]} /></PageHead>
    <div className="runs">
      <Card className="runlist" title="History" count={shown.length}><ul>{shown.slice(0, more).map(r => <li key={r.id}><button type="button" aria-current={r.id === run.id || undefined} onClick={() => { go('runs', String(r.id)); if (innerWidth < 900) document.querySelector('.rundetail')?.scrollIntoView({ behavior: 'smooth' }) }}><span><b>{km(r.km)} km</b><small>{short(dateOf(r))} {dateOf(r).slice(0, 4)}</small></span><span className="num"><b>{r.hr ?? '—'}<small> bpm</small></b><UnderTag u={isUnder(r, ceil)} /></span></button></li>)}</ul>
        {shown.length === 0 && <div className="empty"><p>No runs match this filter.</p></div>}{shown.length > more && <Btn onClick={() => setMore(more + 40)}>Show more</Btn>}</Card>
      <div className="rundetail">
        <Card title={run.name} side={<><Btn onClick={() => go('today', `${dateOf(run)}.picture`)}><ImageSquare />Share</Btn><UnderTag u={isUnder(run, ceil)} /></>}>
          <p className="muted">{short(dateOf(run))} {dateOf(run).slice(0, 4)}, {run.start.slice(11, 16)}</p>
          <dl className="facts"><div><dt>Distance</dt><dd>{km(run.km)}<small>km</small></dd></div><div><dt>Time</dt><dd>{clock(run.sec)}</dd></div><div><dt>Pace</dt><dd>{pace(run.km ? run.sec / run.km : null)}<small>/km</small></dd></div><div><dt>MAF pace</dt><dd>{pace(mafPace([run], ceil))}<small>/km</small></dd></div><div><dt>Average heart rate</dt><dd>{run.hr ?? '—'}<small>bpm</small></dd></div><div><dt>Cadence</dt><dd>{run.cad ?? '—'}<small>spm</small></dd></div></dl>
          {!st ? <div className="skeleton" style={{ height: 270 }} /> : st.err ? <div className="empty"><p>{st.err}</p><Btn onClick={() => setAgain(again + 1)}>Try again</Btn></div> : <HrTrace s={st.s!} ceil={ceil} band={BAND} />}
          {p && <><div className="share">{([['low', p.below], ['in', p.band], ['over', p.above]] as const).map(([c, v]) => v > 0 && <i key={c} className={c} style={{ flexGrow: v }} />)}</div>
            <ul className="legend wide"><li><u className="k low" />Below {ceil - BAND}<b>{int(p.below / 60)} min</b></li><li><u className="k blue" />In the band<b>{int(p.band / 60)} min</b></li><li><u className="k coral" />Over {ceil}<b>{int(p.above / 60)} min</b></li></ul></>}
          <div className="detail-feel"><FeelRow key={run.id} a={run} /></div><ShoePick run={run} />
        </Card>
        <ScoreCard a={run} />
        <RouteCard run={run} />
        <div className="two">
          <Card title="Kilometre splits">{sp.length ? <ul className="splits">{sp.map(x => <li key={x.k}><span>{x.k}</span><div><i className={x.hr != null && x.hr > ceil ? 'over' : ''} style={{ width: `${(x.sec / slow) * 100}%` }} /></div><b>{pace(x.sec)}</b><small>{x.hr ? Math.round(x.hr) : '—'} bpm</small></li>)}</ul> : <div className="empty small"><p>{st ? 'No full kilometre in this run.' : 'Loading'}</p></div>}</Card>
          <Card title="MAF pace, past year" side={<span className="muted">higher is faster</span>}><RangeLine pts={months} normal={null} hue="blue" fmt={v => pace(v)} invert maxGap={1} /><p className={cx('muted', 'foot')}>{months.at(-1)!.v == null ? `Run 15 minutes or more between ${ceil - BAND} and ${ceil} bpm in a month to add a point` : `${MONTHS[monthOf(today)]}: ${pace(months.at(-1)!.v)} /km between ${ceil - BAND} and ${ceil} bpm`}</p></Card>
        </div>
      </div>
    </div></>
}
