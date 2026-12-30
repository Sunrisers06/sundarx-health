import type { AppData, AppState, Stream } from '../shared/types.ts'
export interface Config { mode: 'local' | 'signin' | 'sample'; hasKey: boolean; firebase: null | { projectId: string; apiKey: string; authDomain: string; appId: string } }
export interface SyncStep { step: 'activities' | 'health' | 'runs' | 'done'; done: number; total: number; lastSync: string | null }
export class ApiError extends Error { constructor(message: string, public status: number) { super(message) } }

let getToken: () => Promise<string | null> = async () => null
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = await getToken()
  let r: Response
  try {
    r = await fetch('/api' + path, { ...init, headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) } })
  } catch { throw new ApiError('The app server is not running. Start it with npm run dev.', 0) }
  const b = await r.json().catch(() => null)
  if (!r.ok) throw new ApiError(b?.error ?? `The server answered ${r.status}.`, r.status)
  return b
}
export interface PushInfo { key: string; devices: number; alone: boolean; ready: boolean }
export const api = {
  config: () => call<Config>('/config'),
  data: () => call<{ data: AppData; state: AppState }>('/data'),
  sync: (now = false) => call<SyncStep>(now ? '/sync?now=1' : '/sync', { method: 'POST' }),
  stream: (id: number) => call<Stream>(`/stream/${id}`),
  shape: (id: number) => call<Stream>(`/stream/${id}?shape=1`),
  push: () => call<PushInfo>('/push'),
  pushOn: (sub: PushSubscriptionJSON, tz: string) => call<{ devices: number }>('/push', { method: 'POST', body: JSON.stringify({ sub, tz }) }),
  pushOff: (endpoint: string) => call<{ devices: number }>('/push', { method: 'DELETE', body: JSON.stringify({ endpoint }) }),
  pushTest: (endpoint: string) => call<{ sent: number; failed: number }>('/push/test', { method: 'POST', body: JSON.stringify({ endpoint }) }),
  save: (s: AppState) => call<AppState>('/state', { method: 'PUT', body: JSON.stringify(s) }),
}
/** Loads Google sign-in only when the server asks for it. */
export async function signIn(cfg: NonNullable<Config['firebase']>, onUser: (email: string | null) => void) {
  const [{ initializeApp }, auth] = await Promise.all([import('firebase/app'), import('firebase/auth')])
  const a = auth.getAuth(initializeApp(cfg))
  getToken = async () => (a.currentUser ? a.currentUser.getIdToken() : null)
  auth.onAuthStateChanged(a, u => onUser(u?.email ?? null))
  return { open: () => auth.signInWithPopup(a, new auth.GoogleAuthProvider()), close: () => auth.signOut(a) }
}
