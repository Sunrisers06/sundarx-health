import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowsClockwise, Barbell, Bell, CalendarDots, ChartLine, ClipboardText, Footprints, Gauge, GearSix, Heartbeat, House, List, MagnifyingGlass, Medal, Moon, SignOut, Sneaker, SoccerBall, Sun, Trophy, X } from '@phosphor-icons/react'
import { addDays, monthOf, MONTHS_LONG, short, diffDays } from '../shared/dates.ts'
import { reviewWeek } from '../shared/review.ts'
import { shoeUse } from '../shared/track.ts'
import { challengeMonth, challenges, earned } from '../shared/challenges.ts'
import { monthQuest, points } from '../shared/game.ts'
import { dateOf } from '../shared/maf.ts'
import { kmBetween, outlook } from '../shared/plan.ts'
import { progress, routeOf } from '../shared/routes.ts'
import { useApp } from './store.tsx'
import { ago, clock, int, km } from './format.ts'
import { Btn, cx, IconBtn, Tips, ToastView } from './ui.tsx'
import { Journey } from './charts.tsx'
import { Today } from './pages/today.tsx'
import { Runs } from './pages/runs.tsx'
import { MafPage } from './pages/maf.tsx'
import { Activities } from './pages/activities.tsx'
import { SPORT_ICON } from './pages/picture.tsx'
import { Stats } from './pages/stats.tsx'
import { PlanPage } from './pages/plan.tsx'
import { Health } from './pages/health.tsx'
import { Review } from './pages/review.tsx'
import { Tracking } from './pages/tracking.tsx'
import { Challenges } from './pages/challenges.tsx'
import { Rewards } from './pages/rewards.tsx'
import { Gym } from './pages/gym.tsx'
import { SettingsPage } from './pages/settings.tsx'

export const PAGES = [
  ['today', 'Today', House, Today], ['maf', 'MAF progress', Gauge, MafPage], ['runs', 'Runs', Footprints, Runs], ['activities', 'Activities', SoccerBall, Activities], ['stats', 'Statistics', ChartLine, Stats], ['plan', 'Plan', CalendarDots, PlanPage], ['review', 'Review', ClipboardText, Review], ['health', 'Health', Heartbeat, Health], ['tracking', 'Tracking', Sneaker, Tracking],
  ['challenges', 'Challenges', Medal, Challenges], ['rewards', 'Rewards', Trophy, Rewards], ['gym', 'Gym', Barbell, Gym], ['settings', 'Settings', GearSix, SettingsPage],
] as const
export type PageId = (typeof PAGES)[number][0]
export const go = (p: PageId, arg = '') => { location.hash = `/${p}${arg && '/' + encodeURIComponent(arg)}` }
const read = () => { const [, p, a] = location.hash.split('/'); return { page: (PAGES.some(x => x[0] === p) ? p : 'today') as PageId, arg: decodeURIComponent(a ?? '') } }

function useClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const p = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close() }, k = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('pointerdown', p); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('pointerdown', p); document.removeEventListener('keydown', k) }
  }, [open]) // eslint-disable-line
  return ref
}
function Search() {
  const { data } = useApp(), [q, setQ] = useState(''), [open, setOpen] = useState(false), ref = useClose(open, () => setOpen(false))
  const s = q.trim().toLowerCase()
  const pages = s ? PAGES.filter(p => p[1].toLowerCase().includes(s)) : [], found = s ? data.activities.filter(r => `${r.name} ${r.sport} ${r.place ?? ''} ${short(dateOf(r))} ${dateOf(r)} ${km(r.km)} km`.toLowerCase().includes(s)).slice(0, 7) : []
  const open1 = (r: (typeof found)[number]) => pick(r.sport === 'run' ? 'runs' : 'activities', String(r.id)), pick = (p: PageId, a = '') => { go(p, a); setOpen(false); setQ('') }
  return <div className="search" ref={ref}>
    <MagnifyingGlass weight="bold" /><input type="search" placeholder="Search" aria-label="Find an activity or page" value={q} onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setOpen(true) }}
      onKeyDown={e => { if (e.key === 'Enter') { if (pages[0]) pick(pages[0][0]); else if (found[0]) open1(found[0]) } }} />
    {open && s && <div className="drop">{pages.map(([id, name, I]) => <button type="button" key={id} onClick={() => pick(id)}><I />{name}</button>)}
      {found.map(r => { const I = SPORT_ICON[r.sport]; return <button type="button" key={r.id} onClick={() => open1(r)}><I /><span>{r.name}</span><i>{short(dateOf(r))} {dateOf(r).slice(0, 4)}, {r.km >= 0.1 ? `${km(r.km)} km` : clock(r.sec)}</i></button> })}
      {!pages.length && !found.length && <p>No activity or page matches “{q}”. Try a date like “25 Dec”.</p>}</div>}
  </div>
}
function useNotices() {
  const { state, plan, runs, today, error, ctx } = useApp()
  return useMemo(() => {
    const out: { id: string; text: string; go: PageId; arg?: string; act: string }[] = [], s = state.settings
    if (error) out.push({ id: 'sync', text: error, go: 'settings', act: 'Open settings' })
    if (s.keyExpires) { const n = diffDays(today, s.keyExpires); if (n <= 14) out.push({ id: 'key', text: n < 0 ? 'Your Garmin key has expired.' : `Your Garmin key expires in ${n} ${n === 1 ? 'day' : 'days'}.`, go: 'settings', act: 'Renew it' }) }
    const rw = reviewWeek(today); if (!state.reviews?.[rw] && ctx.data.activities.some(a => dateOf(a) >= rw && dateOf(a) <= addDays(rw, 6)) && diffDays(addDays(rw, 6), today) <= 3) out.push({ id: 'review', text: 'Your week is ready to look back on.', go: 'review', arg: rw, act: 'Take one minute' })
    const last = ctx.data.activities.find(a => a.sec >= 600); if (last && diffDays(dateOf(last), today) <= 2 && state.feels?.[last.id]?.effort == null) out.push({ id: 'feel', text: `How did it feel? ${last.name}`, go: 'today', arg: dateOf(last) === today ? '' : dateOf(last), act: 'Answer in two taps' })
    for (const u of shoeUse(state, runs, today)) if (u.now && u.part >= 0.85) out.push({ id: `shoe${u.shoe.id}`, text: `${u.shoe.name}: ${int(u.km)} of ${int(u.shoe.limit)} km.`, go: 'tracking', act: u.part >= 1 ? 'Time for a new pair' : 'Look for a new pair soon' })
    const o = outlook(plan, s, state.plan, runs, today)
    if (o.behind >= 5) out.push({ id: 'behind', text: `${km(o.behind)} km of planned running is open.`, go: 'plan', act: 'Decide what to do' })
    const cm = challengeMonth(ctx), cs = challenges(ctx, cm)
    for (const b of earned(ctx).filter(b => diffDays(b.got, today) <= 6).reverse()) out.push({ id: b.id, text: `Badge earned: ${b.name}. ${b.pts} points.`, go: 'challenges', act: 'See your badges' })
    if (!cs.some(x => x.joined) && cs.some(x => x.status !== 'ended')) out.push({ id: 'join', text: `${MONTHS_LONG[cm]} challenges are open.`, go: 'challenges', act: 'Choose yours' })
    return out
  }, [state, plan, runs, today, error, ctx])
}
function Bells() {
  const n = useNotices(), [open, setOpen] = useState(false), ref = useClose(open, () => setOpen(false))
  return <div className="bells" ref={ref}><IconBtn label={n.length ? `${n.length} notices` : 'Notices'} aria-expanded={open} onClick={() => setOpen(!open)}><Bell />{n.length > 0 && <em />}</IconBtn>
    {open && <div className="drop right">{n.length ? n.map(x => <button type="button" key={x.id} className="notice" onClick={() => { go(x.go, x.arg); setOpen(false) }}><span>{x.text}</span><b>{x.act}</b></button>) : <p>Nothing needs you right now.</p>}</div>}</div>
}

export function Shell() {
  const app = useApp(), { state, today, data, mode, syncing, sync, update, runs, ctx, signOut, error } = app
  const [at, setAt] = useState(read), [menu, setMenu] = useState(false), scroller = useRef<HTMLElement>(null)
  useEffect(() => { const f = () => { setAt(old => { const n = read(); if (n.page !== old.page) { scroller.current?.scrollTo(0, 0); window.scrollTo(0, 0) } return n }); setMenu(false) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const [, title, , Page] = PAGES.find(p => p[0] === at.page)!
  useEffect(() => { document.title = `${title}, SundarX Health` }, [title])
  const s = state.settings, first = (s.name || data.profile.fullName || 'runner').split(' ')[0], hour = new Date().getHours()
  const hello = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const dark = s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const route = routeOf(s.route), done = kmBetween(runs, `${s.year}-01-01`, `${s.year}-12-31`), pr = progress(route, done)
  const month = today < `${s.year}-01-01` ? 0 : monthOf(today)
  const quest = useMemo(() => monthQuest(ctx, month), [ctx, month]), pts = useMemo(() => points(ctx), [ctx])
  const theme = () => update('', x => { x.settings.theme = dark ? 'light' : 'dark' })
  const syncText = syncing ? (syncing.step === 'activities' ? 'Reading activities' : syncing.step === 'health' ? `Health history ${Math.round((syncing.done / syncing.total) * 100)}%` : syncing.step === 'runs' ? `Run files ${syncing.done} of ${syncing.total}` : 'Finishing') : mode === 'sample' ? 'Sample data' : error ? 'Last sync failed' : `Updated ${ago(data.lastSync)}`
  const nav = <nav aria-label="Pages">{PAGES.map(([id, name, I]) => <a key={id} href={`#/${id}`} aria-current={id === at.page ? 'page' : undefined}><I />{name}</a>)}</nav>

  return <div className="stage"><div className="frame">
    <aside className="sidebar">
      <a className="logo" href="#/today" aria-label="SundarX Health, today"><img src={`${import.meta.env.BASE_URL}icon.svg`} width="42" height="42" alt="" /><i className="wordmark" /></a>
      <div className="hello"><h1>{hello}<br />{first}</h1><p>{syncText}</p></div>
      <div className="navbox">{nav}</div>
      <div className="orbs">
        <IconBtn label={syncing ? syncText : 'Sync with Garmin'} className={cx('dark', syncing && 'spin')} disabled={!!syncing || mode === 'sample'} onClick={sync}><ArrowsClockwise weight="bold" /></IconBtn>
        <IconBtn label={dark ? 'Light theme' : 'Dark theme'} onClick={theme}>{dark ? <Sun /> : <Moon />}</IconBtn>
        <IconBtn label="Settings" onClick={() => go('settings')}><GearSix /></IconBtn>
        {signOut && <IconBtn label="Sign out" onClick={signOut}><SignOut /></IconBtn>}
      </div>
      <div className="sidequest">
        <Journey route={route} done={done} small />
        <p className="big"><b>{int(pr.at)}</b> / {int(pr.end)} km</p>
        <p>{pr.done ? 'You made it to the end' : pr.next ? `Next stop: ${pr.next.name}` : ''}</p>
        <p className="muted">{quest.name}: {quest.parts.filter(p => p.done).length} of {quest.parts.length}</p>
        <Btn kind="main" onClick={() => go('rewards')}>{int(pts.balance)} points</Btn>
      </div>
    </aside>
    <header className="topbar">
      <a className="logo phone" href="#/today" aria-label="SundarX Health, today"><i className="wordmark" /></a>
      <Search />
      <div className="topright">{mode === 'sample' && <span className="sample">Sample data</span>}<Bells /><button type="button" className="who" onClick={() => go('settings')}><span className="avatar">{first[0]?.toUpperCase()}</span><b>{s.name || data.profile.fullName || 'Runner'}</b></button>
      </div>
    </header>
    <nav className="dock" aria-label="Main pages">{(['today', 'plan', 'activities', 'stats'] as const).map(id => { const [, name, I] = PAGES.find(p => p[0] === id)!; return <a key={id} href={`#/${id}`} aria-current={id === at.page ? 'page' : undefined}><I size={22} />{id === 'stats' ? 'Stats' : name}</a> })}
      <button type="button" aria-expanded={menu} aria-current={!['today', 'plan', 'activities', 'stats'].includes(at.page) ? 'page' : undefined} onClick={() => setMenu(!menu)}>{menu ? <X size={22} weight="bold" /> : <List size={22} weight="bold" />}More</button></nav>
    {menu && <><div className="shade" onClick={() => setMenu(false)} /><div className="phonemenu">{nav}<div className="phonemenu-foot"><span>{syncText}</span><Btn onClick={theme}>{dark ? 'Light theme' : 'Dark theme'}</Btn>{mode !== 'sample' && <Btn onClick={sync} disabled={!!syncing}>Sync</Btn>}{signOut && <Btn onClick={signOut}>Sign out</Btn>}</div></div></>}
    <main className="panel" ref={scroller} key={at.page}><Page arg={at.arg} /></main>
  </div><Tips /><ToastView /></div>
}
