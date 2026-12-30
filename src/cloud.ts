import type { Stream } from '../shared/types.ts'
import { load, meta, readState, writeState } from '../shared/data.ts'
import { addDevice, devices, dropDevice } from '../shared/devices.ts'
import { firestoreStore, StoreError } from '../shared/store.ts'
import { ApiError, type Api } from './api.ts'

/** The published page has no server of its own: it reads the private storage as the signed-in person. */
export function cloud(project: string, token: () => Promise<string | null>): Api {
  const s = firestoreStore(project, token), zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const safe = <A extends unknown[], T>(f: (...a: A) => Promise<T>) => (...a: A) => f(...a).catch(e => { throw e instanceof ApiError ? e : e instanceof StoreError ? new ApiError(e.message, e.status) : new ApiError('No connection. Check your internet and try again.', 0) })
  const stream = safe(async (id: number) => { const x = await s.get<Stream>(`stream_${id}`); if (!x) throw new ApiError('The details of this run have not arrived from Garmin yet. Look again later.', 404); return x })
  return {
    data: safe(async () => {
      const [data, state, tz] = await Promise.all([load(s), readState(s), s.get<string>('zone')])
      if (tz !== zone) await s.put('zone', zone) // the GitHub job needs to know which day it is where you are
      return { data, state }
    }),
    // Garmin is read by the job on GitHub, not from here. This reports how that went.
    sync: safe(async () => { const [m, bad] = await Promise.all([meta(s), s.get<string>('trouble')]); if (bad) throw new ApiError(bad, 502); return { step: 'done', done: 0, total: 0, lastSync: m.lastSync } }),
    stream, shape: stream,
    push: safe(async () => { const [v, p] = await Promise.all([s.get<{ publicKey: string }>('vapid'), devices(s)]); if (!v) throw new ApiError('Reminders are ready after the first update from Garmin.', 503); return { key: v.publicKey, devices: p.devices.length } }),
    pushOn: safe(async (sub: PushSubscriptionJSON, tz: string) => ({ devices: await addDevice(s, { endpoint: sub.endpoint!, p256dh: sub.keys!.p256dh, auth: sub.keys!.auth, tz }, location.origin) })),
    pushOff: safe(async (endpoint: string) => ({ devices: await dropDevice(s, endpoint) })),
    pushTest: async () => { throw new ApiError('A test works only in the app on your computer.', 400) },
    save: safe(async state => { const x = await writeState(s, state); if (!x) throw new ApiError('Changed in another window. The latest version is loaded now.', 409); return x }),
  }
}
