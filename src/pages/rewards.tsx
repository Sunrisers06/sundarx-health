import { useMemo, useState } from 'react'
import { Bed, Flag, ForkKnife, Gift, HandHeart, Heartbeat, Medal, Moon, PencilSimple, Plus, SealCheck, Sneaker, Suitcase, Ticket, Trash, Trophy } from '@phosphor-icons/react'
import type { Treat } from '../../shared/types.ts'
import { monthOf, MONTHS_LONG, short, weekStart } from '../../shared/dates.ts'
import { badges, gameStart, monthQuest, points, streak, weekTasks } from '../../shared/game.ts'
import { kmBetween } from '../../shared/plan.ts'
import { progress, ROUTES, routeOf } from '../../shared/routes.ts'
import { useApp } from '../store.tsx'
import { Btn, Card, cx, IconBtn, Modal, Stepper } from '../ui.tsx'
import { Journey } from '../charts.tsx'
import { int, km, uid } from '../format.ts'
import { PageHead } from '../head.tsx'
import { TaskRow } from './shared.tsx'

const ICONS: Record<string, typeof Gift> = { meal: ForkKnife, massage: HandHeart, shoe: Sneaker, trip: Suitcase, ticket: Ticket, gift: Gift }
export function Rewards(_: { arg: string }) {
  const { ctx, state, runs, today, update } = useApp(), s = state.settings
  const [edit, setEdit] = useState<Treat | null>(null), [claim, setClaim] = useState<Treat | null>(null), [routes, setRoutes] = useState(false)
  const p = useMemo(() => points(ctx), [ctx]), sk = useMemo(() => streak(ctx), [ctx]), bs = useMemo(() => badges(ctx), [ctx]), week = weekStart(today), tasks = useMemo(() => weekTasks(ctx, week), [ctx, week])
  const mon = today < `${s.year}-01-01` ? 0 : monthOf(today), q = useMemo(() => monthQuest(ctx, mon), [ctx, mon]), route = routeOf(s.route), done = kmBetween(runs, `${s.year}-01-01`, `${s.year}-12-31`), pr = progress(route, done)
  const save = () => { const t = edit!; update(state.treats.some(x => x.id === t.id) ? 'Treat changed' : 'Treat added', a => { const i = a.treats.findIndex(x => x.id === t.id), v = { ...t, name: t.name.trim() }; if (i < 0) a.treats.push(v); else a.treats[i] = v }); setEdit(null) }
  return <><PageHead title="Rewards"><Btn onClick={() => setRoutes(true)}><Flag />Change route</Btn></PageHead>
    <Card title={route.name} className="journeycard" side={<span className="muted">{int(pr.at)} of {int(pr.end)} km</span>}><Journey route={route} done={done} />
      <p className="foot">{pr.done ? 'Journey complete.' : pr.next && <><b>{km(pr.next.km - pr.at)} km</b> to {pr.next.name}.</>}{today < `${s.year}-01-01` && <span className="muted"> The road opens on 1 January.</span>}</p></Card>
    <div className="rewardgrid">
      <section className="card accent"><div className="accent-t"><span className="blob white"><Trophy /></span><p>Points to spend</p></div><p className="hero">{int(p.balance)}</p>
        <ul><li><Heartbeat />{int(p.band)} from time in the band</li><li><Bed />{int(p.rest)} from rest days and gym</li><li><Moon />{int(p.sleep)} from sleep</li><li><Medal />{int(p.tasks)} from tasks</li><li><SealCheck />{int(p.challenges)} from challenges</li></ul><p className="small">Since {short(s.started > gameStart(s.year) ? s.started : gameStart(s.year))}. Distance beyond your safe limit earns nothing.</p></section>
      <Card title="This week"><ul className="tasks">{tasks.map(t => <TaskRow key={t.id} t={t} />)}</ul></Card>
      <Card title={`${MONTHS_LONG[mon]}: ${q.name}`} side={<span className="tag">{q.pts} bonus</span>}><ul className="tasks">{q.parts.map(t => <TaskRow key={t.id} t={t} />)}</ul></Card>
      <Card title="Treats" className="shop" side={<Btn onClick={() => setEdit({ id: uid(), name: '', cost: 500, icon: 'gift' })}><Plus weight="bold" />Add</Btn>}><ul>{state.treats.map(t => { const I = ICONS[t.icon] ?? Gift, can = p.balance >= t.cost; return <li key={t.id}><span className="blob pink"><I /></span><div><b>{t.name}</b><small>{can ? `${int(t.cost)} points` : `${int(t.cost - p.balance)} points to go`}</small></div><IconBtn label={`Edit ${t.name}`} onClick={() => setEdit(t)}><PencilSimple /></IconBtn><Btn kind={can ? 'main' : 'soft'} disabled={!can} onClick={() => setClaim(t)}>Claim</Btn></li> })}</ul>{state.treats.length === 0 && <div className="empty small"><p>Add something you would enjoy earning.</p></div>}
        {state.claims.length > 0 && <details><summary>{state.claims.length} claimed</summary><ul className="claims">{state.claims.map(c => <li key={c.id}>{c.name}<span>{short(c.d)}, {int(c.cost)} points</span></li>)}</ul></details>}</Card>
      <Card title="Weeks in a row" className="streak"><p className="hero">{sk.count}<span>{sk.count === 1 ? 'week' : 'weeks'}</span></p><p className="muted">Best {sk.best}</p><ul className="passes">{[0, 1].map(i => <li key={i} className={cx(i < sk.passesLeft && 'on')}><Ticket />Rest pass</li>)}</ul><p className="small muted">A week counts at 80% of its distance or two tasks. A pass covers one that does not. Two passes every quarter.</p></Card>
      <Card title="Badges" className="badges" count={bs.filter(b => b.got).length}><ul>{bs.map(b => <li key={b.id} className={cx(b.got && 'got')}><span><Medal size={30} /></span><b>{b.name}</b><small>{b.detail}</small>{b.got && <em>{short(b.got)} {b.got.slice(0, 4)}</em>}</li>)}</ul></Card>
    </div>
    {routes && <Modal title="Choose your route" onClose={() => setRoutes(false)}><div className="routes">{ROUTES.map(r => <button type="button" key={r.id} aria-pressed={r.id === s.route} onClick={() => { update(`Route: ${r.name}`, a => { a.settings.route = r.id }); setRoutes(false) }}><b>{r.name}</b><span>{int(r.marks.at(-1)!.km)} km, {r.marks.length - 1} stops</span></button>)}</div><p className="small muted">Every kilometre you run in {s.year} moves you one kilometre. Distances and heights are approximate.</p></Modal>}
    {claim && <Modal title={`Claim ${claim.name}?`} onClose={() => setClaim(null)} foot={<Btn kind="main" onClick={() => { update(`Claimed: ${claim.name}. Enjoy it`, a => { a.claims.unshift({ id: uid(), name: claim.name, cost: claim.cost, d: today }) }); setClaim(null) }}>Claim for {int(claim.cost)} points</Btn>}><p className="lead">You keep {int(p.balance - claim.cost)} points. Then go and actually do it.</p></Modal>}
    {edit && <Modal title={state.treats.some(t => t.id === edit.id) ? 'Edit treat' : 'Add treat'} onClose={() => setEdit(null)} foot={<>{state.treats.some(t => t.id === edit.id) && <Btn onClick={() => { update('Treat removed', a => { a.treats = a.treats.filter(t => t.id !== edit.id) }); setEdit(null) }}><Trash />Remove</Btn>}<Btn kind="main" disabled={!edit.name.trim()} onClick={save}>Save treat</Btn></>}>
      <label className="field col"><b>Name</b><input className="input" autoFocus maxLength={60} value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></label><div className="field"><div><b>Price</b><small>A steady week earns about 300 to 400 points</small></div><Stepper label="price" value={edit.cost} onChange={v => setEdit({ ...edit, cost: v })} step={100} min={50} max={50000} /></div>
      <div className="field col"><b>Icon</b><div className="chips">{Object.entries(ICONS).map(([k, I]) => <button type="button" key={k} aria-label={k} aria-pressed={k === edit.icon} onClick={() => setEdit({ ...edit, icon: k })}><I size={20} /></button>)}</div></div></Modal>}
  </>
}
