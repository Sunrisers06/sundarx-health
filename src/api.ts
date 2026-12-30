import type { AppData, AppState, Stream } from '../shared/types.ts'
import { cloud } from './cloud.ts'
/** local and sample come from the server on your computer; online is the page on GitHub. */
export interface Config { mode: 'local' | 'sample' | 'online' }
export interface SyncStep { step: 'activities' | 'health' | 'runs' | 'done'; done: number; total: number; lastSync: string | null; note?: string | null }
export interface PushInfo { key: string; devices: number }
export interface Api {
  data: () => Promise<{ data: AppData; state: AppState }>
  sync: (now?: boolean) => Promise<SyncStep>
  stream: (id: number) => Promise<Stream>
  shape: (id: number) => Promise<Stream>
  push: () => Promise<PushInfo>
  pushOn: (sub: PushSubscriptionJSON, tz: string) => Promise<{ devices: number }>
  pushOff: (endpoint: string) => Promise<{ devices: number }>
  pushTest: (endpoint: string) => Promise<{ sent: number; failed: number }>
  save: (s: AppState) => Promise<AppState>
}
export class ApiError extends Error { constructor(message: string, public status: number) { super(message) } }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api' + path, { ...init, headers: init.body ? { 'Content-Type': 'application/json' } : {} })
  } catch { throw new ApiError('The app server is not running. Start it with npm run dev.', 0) }
  const b = await r.json().catch(() => null)
  if (!r.ok) throw new ApiError(b?.error ?? `The server answered ${r.status}.`, r.status)
  return b
}
const own: Api = {
  data: () => call('/data'),
  sync: (now = false) => call(now ? '/sync?now=1' : '/sync', { method: 'POST' }),
  stream: id => call(`/stream/${id}`),
  shape: id => call(`/stream/${id}?shape=1`),
  push: () => call('/push'),
  pushOn: (sub, tz) => call('/push', { method: 'POST', body: JSON.stringify({ sub, tz }) }),
  pushOff: endpoint => call('/push', { method: 'DELETE', body: JSON.stringify({ endpoint }) }),
  pushTest: endpoint => call('/push/test', { method: 'POST', body: JSON.stringify({ endpoint }) }),
  save: s => call('/state', { method: 'PUT', body: JSON.stringify(s) }),
}

/* The GitHub workflow sets this when it builds the page. It is only a name: without your key nobody can open that repository. */
const { VITE_DATA_REPO } = import.meta.env as Record<string, string | undefined>
export const DATA_REPO = VITE_DATA_REPO ?? ''
const online = DATA_REPO ? cloud(DATA_REPO) : null
export const api: Api = online?.api ?? own
/** The login of the published page. On your computer there is none. */
export const door = online?.door ?? null
export const config = async (): Promise<Config> => (online ? { mode: 'online' } : call('/config'))
