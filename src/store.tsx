import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppData, AppState, Stream } from '../shared/types.ts'
import { defaultState } from '../shared/defaults.ts'
import { localToday } from '../shared/dates.ts'
import { buildPlan, type Plan } from '../shared/plan.ts'
import { ceilingOf, runsOf } from '../shared/maf.ts'
import { sampleData, sampleShape, sampleStream } from '../shared/sample.ts'
import type { Activity, Day } from '../shared/types.ts'
import type { Ctx } from '../shared/game.ts'
import { challengeMonth, challenges, join } from '../shared/challenges.ts'
import { withSleep } from '../shared/track.ts'
import { settle } from '../shared/settle.ts'
import { api, ApiError, type Config, type SyncStep } from './api.ts'

export interface Toast { id: number; text: string; undo?: boolean; bad?: boolean }
export interface App {
  /** `data.days` holds the sleep you wrote down too. `watch` is the days as Garmin sent them. */
  mode: Config['mode']; data: AppData; watch: Day[]; state: AppState; plan: Plan; ctx: Ctx; today: string; runs: Activity[]; ceil: number
  update: (label: string, f: (s: AppState) => void) => void
  undo: () => void; canUndo: boolean
  sync: () => void; syncing: SyncStep | null; error: string | null
  toast: Toast | null; say: (text: string) => void; dismiss: () => void
  getStream: (id: number) => Promise<Stream>
  getTrack: (id: number) => Promise<Stream>
  signOut?: () => void
}
/** The sample runner joined every challenge so far, so the badge shelf is not empty. */
function joinPast(state: AppState, data: AppData) {
  const today = localToday(), plan = buildPlan(state.settings, state.plan, runsOf(data.activities), today), c = { data, state, plan, today }
  for (let m = 0; m <= challengeMonth(c); m++) join(state, challenges(c, m).map(x => ({ ...x, status: 'open' })))
}
const C = createContext<App>(null!)
export const useApp = () => useContext(C)
const KEY = 'maf-year-sample'

export function Provider({ mode, signOut, children, loading }: { mode: Config['mode']; signOut?: () => void; children: ReactNode; loading: (error: string | null, retry: () => void) => ReactNode }) {
  const [today, setToday] = useState(localToday)
  const [raw, setData] = useState<AppData | null>(null)
  const [state, setState] = useState<AppState>(defaultState)
  const [error, setError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState<SyncStep | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [history, setHistory] = useState<AppState[]>([])
  const data = useMemo(() => raw && { ...raw, days: withSleep(raw.days, state.sleeps) }, [raw, state.sleeps])
  const latest = useRef(state), saving = useRef<Promise<void>>(Promise.resolve()), busy = useRef(false), tid = useRef(0)
  latest.current = state
  const view = useRef<Ctx | null>(null)
  const notify = useCallback((t: Omit<Toast, 'id'>) => setToast({ ...t, id: ++tid.current }), [])

  const load = useCallback(async () => {
    if (mode === 'sample') {
      setData(sampleData(localToday()))
      const raw = localStorage.getItem(KEY), d = defaultState(); d.settings.name = 'Runner'
      if (!raw) joinPast(d, sampleData(localToday()))
      setState(raw ? { ...d, ...JSON.parse(raw) } : d)
      return
    }
    const r = await api.data()
    setData(r.data); setState(r.state)
    return r.data
  }, [mode])

  const have = useRef<AppData | null>(null); have.current = data
  /** `asked` = you pressed the button: look again even if the last look was a moment ago, and say what came in. */
  const run = useCallback(async (asked: boolean) => {
    if (mode === 'sample' || busy.current) return
    busy.current = true; setError(null); setSyncing({ step: 'activities', done: 0, total: 0, lastSync: null })
    try {
      const known = new Set(have.current?.activities.map(a => a.id))
      for (let i = 0; ; i++) {
        const p = await api.sync(asked && i === 0)
        setSyncing(p)
        if (mode === 'online' && p.step === 'done' && i === 0 && !asked) break // just read, and nothing newer since
        if (p.step === 'done' || (mode !== 'online' && i % 3 === 0)) {
          await saving.current
          const r = await api.data(), d = r.data; setData(d)
          if (r.state.rev > rev.current) { rev.current = r.state.rev; latest.current = r.state; setState(r.state); setHistory([]) } // changed on another device
          if (asked && p.note) notify({ text: p.note, bad: true })
          else if (asked && p.step === 'done') { const n = d.activities.filter(a => !known.has(a.id)).length; notify({ text: n ? `${n} new ${n === 1 ? 'activity' : 'activities'} added` : 'Up to date. New data appears after your watch syncs with Garmin Connect' }) }
        }
        if (p.step === 'done' || i > 400) break
      }
    } catch (e) { setError((e as Error).message) }
    busy.current = false; setSyncing(null)
  }, [mode, notify])
  const sync = useCallback(() => { void run(true) }, [run])

  const start = useCallback(() => {
    setError(null)
    load().then(d => { if (d) void run(false) }) // asks Garmin, at most once a minute on your computer and once in ten minutes online
      .catch(e => setError((e as Error).message))
  }, [load, run])
  useEffect(start, [start])
  useEffect(() => {
    const f = () => { if (!document.hidden) setToday(localToday()) }
    document.addEventListener('visibilitychange', f); const t = setInterval(f, 60_000)
    return () => { document.removeEventListener('visibilitychange', f); clearInterval(t) }
  }, [])

  const persist = useCallback((next: AppState) => {
    latest.current = next; setState(next)
    if (mode === 'sample') { localStorage.setItem(KEY, JSON.stringify(next)); return }
    // Saves run one after another, each on top of the revision the server returned last.
    saving.current = saving.current.then(async () => {
      try {
        const saved = await api.save({ ...next, rev: rev.current })
        rev.current = saved.rev
      } catch (e) {
        notify({ text: e instanceof ApiError ? e.message : 'That change was not saved.', bad: true })
        const r = await api.data().catch(() => null)
        if (r) { rev.current = r.state.rev; latest.current = r.state; setState(r.state); setHistory([]) }
      }
    })
  }, [mode, notify])
  const rev = useRef(0)
  useEffect(() => { rev.current = Math.max(rev.current, state.rev) }, [state.rev])

  const update = useCallback((label: string, f: (s: AppState) => void) => {
    // Taken now: React may run the history updater after the new state is already in place.
    const before = latest.current, changed = structuredClone(before); f(changed)
    const next = view.current ? settle({ ...view.current, state: before }, changed) : changed
    setHistory(h => [...h.slice(-19), before]); persist(next)
    if (label) notify({ text: label, undo: true })
  }, [persist, notify])
  const undo = useCallback(() => {
    const prev = history.at(-1); if (!prev) return
    setHistory(h => h.slice(0, -1)); persist(prev); notify({ text: 'Undone' })
  }, [history, persist, notify])

  const runs = useMemo(() => (data ? runsOf(data.activities) : []), [data])
  const plan = useMemo(() => buildPlan(state.settings, state.plan, runs, today), [state.settings, state.plan, runs, today])
  const ctx = useMemo(() => ({ data: data!, state, plan, today }), [data, state, plan, today])
  view.current = data ? ctx : null
  useEffect(() => {
    if (!data) return // until your settings arrive, index.html shows the theme you used last
    const t = state.settings.theme, os = matchMedia('(prefers-color-scheme: dark)')
    const paint = () => {
      const now = t === 'system' ? (mode !== 'sample' && os.matches ? 'dark' : 'light') : t
      document.documentElement.dataset.theme = now
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', now === 'dark' ? '#1f2737' : '#ffffff')
    }
    paint(); try { localStorage.setItem('maf-year-theme', t) } catch { /* private window */ }
    os.addEventListener('change', paint)
    return () => os.removeEventListener('change', paint)
  }, [state.settings.theme, mode, data])

  const getStream = useCallback(async (id: number) => {
    if (mode === 'sample') { const a = runs.find(r => r.id === id)!; return sampleStream(id, a.km, a.hr!) }
    const s = await api.stream(id)
    if (runs.find(r => r.id === id)?.hist === undefined) setData((await api.data()).data)
    return s
  }, [mode, runs])

  const getTrack = useCallback(async (id: number) => { if (mode !== 'sample') return api.shape(id); const a = runs.find(r => r.id === id)!; return { ...sampleStream(id, a.km, a.hr!), shape: sampleShape(id) } }, [mode, runs])

  if (!data) return <>{loading(error, start)}</>
  return <C.Provider value={{ mode, data, watch: raw!.days, state, plan, ctx, today, runs, ceil: ceilingOf(state.settings), update, undo, canUndo: history.length > 0, sync, syncing, error, toast, say: text => notify({ text }), dismiss: () => setToast(null), getStream, getTrack, signOut }}>{children}</C.Provider>
}
