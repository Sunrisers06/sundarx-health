import { useMemo, useState } from 'react'
import { CaretLeft, CaretRight, CheckCircle, Plus } from '@phosphor-icons/react'
import { diffDays, iso, MONTHS, MONTHS_LONG, short } from '../../shared/dates.ts'
import { challengeMonth, challenges, earned, join, leave, type Challenge } from '../../shared/challenges.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, IconBtn } from '../ui.tsx'
import { int, km } from '../format.ts'
import { PageHead } from '../head.tsx'
import { MedalArt } from '../medal.tsx'

const num = (c: Challenge, v: number) => (c.unit === 'km' ? km(v) : int(v))
const progressText = (c: Challenge) => `${num(c, c.now)} of ${num(c, c.goal)} ${c.unit}`
const days = (n: number) => (n === 1 ? '1 day' : `${n} days`)
function when(c: Challenge, today: string) {
  if (c.joined && c.got) return `Earned ${short(c.got)}`
  if (c.status === 'soon') return `Starts in ${days(diffDays(today, c.from))}`
  if (c.status === 'ended') return 'Ended'
  const n = diffDays(today, c.to); return n ? `${days(n)} left` : 'Last day'
}

function Item({ c }: { c: Challenge }) {
  const { today, update } = useApp(), won = c.joined && !!c.got
  return <li className={cx('card chal', won && 'won', !c.joined && 'open')}>
    <MedalArt kind={c.kind} part={won ? 1 : c.joined ? Math.min(0.97, c.now / c.goal) : 0} />
    <div className="chal-t"><h3>{c.name}</h3><p>{c.detail}</p></div>
    <div className="chal-p"><div className="bar" role="progressbar" aria-label={c.name} aria-valuenow={Math.round(Math.min(1, c.now / c.goal) * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100, (c.now / c.goal) * 100)}%` }} /></div><small><span>{progressText(c)}</span><span>{when(c, today)}</span></small></div>
    <footer><span className="tag">{c.pts} points</span>
      {won ? <span className="tag good"><CheckCircle /> Badge earned</span>
        : c.joined ? c.status === 'ended' ? <span className="tag">Not finished</span> : <Btn onClick={() => update(`Left ${c.name}`, s => leave(s, c.id))} aria-label={`Leave ${c.name}`}>Leave</Btn>
        : c.status === 'ended' ? <span className="tag">Not joined</span> : <Btn kind="main" onClick={() => update(`Joined ${c.name}`, s => join(s, [c]))} aria-label={`Join ${c.name}`}>Join</Btn>}</footer>
  </li>
}

export function Challenges(_: { arg: string }) {
  const { ctx, state, today, update } = useApp(), y = state.settings.year, now = challengeMonth(ctx)
  const [m, setM] = useState(now), set = useMemo(() => challenges(ctx, m), [ctx, m]), won = useMemo(() => earned(ctx), [ctx])
  // Joining opens one month ahead, so goals are set from a plan that is close.
  const canJoin = m <= now + 1, open = canJoin ? set.filter(c => !c.joined && c.status !== 'ended') : [], mine = set.filter(c => c.joined), done = mine.filter(c => c.got), first = iso(y, m, 1), last = iso(y, m + 1, 0)
  return <><PageHead title="Challenges">{open.length > 0 && <Btn kind="main" onClick={() => update(`Joined ${open.length} ${open.length === 1 ? 'challenge' : 'challenges'}`, s => join(s, open))}><Plus weight="bold" />Join all {open.length}</Btn>}</PageHead>
    <section className="card chalhead"><div><h2>{MONTHS_LONG[m]} {y}</h2><p className="muted">{today < first ? `Starts in ${days(diffDays(today, first))}` : today > last ? 'Ended' : diffDays(today, last) ? `${days(diffDays(today, last))} left` : 'Last day'}</p></div>
      <dl><div><dt>Joined</dt><dd>{mine.length}<small>of {set.length}</small></dd></div><div><dt>Badges</dt><dd>{done.length}</dd></div><div><dt>Points</dt><dd>{int(done.reduce((n, c) => n + c.pts, 0))}<small>of {int(set.reduce((n, c) => n + c.pts, 0))}</small></dd></div></dl>
      <div className="row tight"><IconBtn label="Month before" disabled={m === 0} onClick={() => setM(m - 1)}><CaretLeft weight="bold" /></IconBtn><IconBtn label="Month after" disabled={m >= Math.min(11, now + 1)} onClick={() => setM(m + 1)}><CaretRight weight="bold" /></IconBtn></div></section>
    <ul className="chals">{set.map(c => <Item key={c.id} c={c} />)}</ul>
    <Card title={`Badges of ${y}`} count={won.length} className="shelfcard"><ol className="shelf">{MONTHS.map((name, i) => { const xs = won.filter(b => b.id.slice(5, 7) === String(i + 1).padStart(2, '0'))
      return <li key={name} className={cx(i === now && 'now')}><button type="button" disabled={i > now + 1} aria-pressed={i === m} onClick={() => { setM(i) }}>{name}</button>
        <div>{xs.length ? xs.map(b => <span key={b.id} tabIndex={0} aria-label={`${b.name}, earned ${short(b.got)}`} data-tip={`${b.name}\nEarned ${short(b.got)}, ${b.pts} points`}><MedalArt kind={b.kind} part={1} size={44} /></span>) : <i>{i > now ? 'Ahead' : 'None yet'}</i>}</div></li> })}</ol></Card>
    <p className="small muted chalnote">These are this app's own challenges. Badges you earn in Garmin Connect stay there. You can join late: everything since the first day of a challenge counts. Goals stay as they were when you joined.</p>
  </>
}
