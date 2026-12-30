import type { Stream } from '../shared/types.ts'
import { load, readState, writeState } from '../shared/data.ts'
import { addDevice, devices, dropDevice } from '../shared/devices.ts'
import { cleanKey, hub, HubError, whyRefused } from '../shared/github.ts'
import { ApiError, type Api, type SyncStep } from './api.ts'

const FRESH = 10 * 60_000, KEY = 'sundarx-health-key'
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const kept = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }

/** The published page has no server: with your key it reads and changes the private data repository. */
export function cloud(repo: string) {
  let key = kept(), waiting: { after: number; since: number } | null = null
  const h = hub(repo, () => key), s = h.store, zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const safe = <A extends unknown[], T>(f: (...a: A) => Promise<T>) => (...a: A) => f(...a).catch(e => { throw e instanceof ApiError ? e : e instanceof HubError ? new ApiError(e.message, e.status) : new ApiError('No connection. Check your internet and try again.', 0) })
  const stream = safe(async (id: number) => { const x = await s.get<Stream>(`stream_${id}`); if (!x) throw new ApiError('The details of this run have not arrived from Garmin yet. Look again later.', 404); return x })
  const done = (lastSync: string | null): SyncStep => ({ step: 'done', done: 0, total: 0, lastSync })
  const api: Api = {
    data: safe(async () => {
      const [data, state, tz, last] = await Promise.all([load(s), readState(s), s.get<string>('zone'), h.last().catch(() => undefined)])
      if (tz !== zone) await s.put('zone', zone) // the update job needs to know which day it is where you are
      if (last && last.updated_at > (data.lastSync ?? '')) data.lastSync = last.updated_at
      return { data, state }
    }),
    // Asks the job on GitHub to read Garmin, then waits for it. Garmin's key never comes to this page.
    sync: safe(async (now = false) => {
      if (!waiting) {
        const last = await h.last()
        if (!now && last && Date.now() - Date.parse(last.updated_at) < FRESH) return done(last.updated_at)
        const newest = await h.newest(), busy = !!newest && newest.status !== 'completed'
        if (!busy) await h.start()
        waiting = { after: busy ? newest.id - 1 : newest?.id ?? 0, since: Date.now() }
      }
      await wait(4000)
      const run = await h.newest()
      if (run && run.id > waiting.after && run.status === 'completed') {
        waiting = null
        const bad = run.conclusion !== 'success' ? 'The update on GitHub stopped. See Actions in the data repository.' : await s.get<string>('trouble')
        if (bad) throw new ApiError(bad, 502)
        return done(run.updated_at)
      }
      if (Date.now() - waiting.since > 5 * 60_000) { waiting = null; throw new ApiError('Garmin is still being read. Look again in a few minutes.', 504) }
      return { step: 'activities', done: 0, total: 0, lastSync: null }
    }),
    stream, shape: stream,
    push: safe(async () => { const [v, p] = await Promise.all([s.get<{ publicKey: string }>('vapid'), devices(s)]); if (!v) throw new ApiError('Reminders are ready after the first update from Garmin.', 503); return { key: v.publicKey, devices: p.devices.length } }),
    pushOn: safe(async (sub: PushSubscriptionJSON, tz: string) => {
      const d = { endpoint: sub.endpoint!, p256dh: sub.keys!.p256dh, auth: sub.keys!.auth, tz }, p = await devices(s)
      return { devices: p.devices.some(x => JSON.stringify(x) === JSON.stringify(d)) ? p.devices.length : await addDevice(s, d, location.origin) }
    }),
    pushOff: safe(async (endpoint: string) => ({ devices: await dropDevice(s, endpoint) })),
    pushTest: async () => { throw new ApiError('A test works only in the app on your computer.', 400) },
    save: safe(async state => { const x = await writeState(s, state); if (!x) throw new ApiError('Changed on another device. The latest version is loaded now.', 409); return x }),
  }
  return {
    api,
    door: {
      has: () => !!key,
      /** Keeps the key on this device only after GitHub has accepted it. */
      open: safe(async (typed: string) => { const old = key; key = cleanKey(typed); try { await h.enter(); localStorage.setItem(KEY, key) } catch (e) { const bad = key; key = old; throw e instanceof HubError && e.status === 401 ? new ApiError(whyRefused(bad), 401) : e } }),
      close: () => { localStorage.removeItem(KEY); location.reload() }, // a fresh page, so nothing of your data stays in memory
    },
  }
}
