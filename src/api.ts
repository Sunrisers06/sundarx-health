import type { AppData, AppState, Stream } from '../shared/types.ts'
import { cloud } from './cloud.ts'
/** local and sample come from the server on your computer; signin and locked are the page on GitHub, after and before its setup. */
export interface Config { mode: 'local' | 'sample' | 'signin' | 'locked' }
export interface SyncStep { step: 'activities' | 'health' | 'runs' | 'done'; done: number; total: number; lastSync: string | null }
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

/* Set by the GitHub workflow when it builds the page. Neither is a secret: the storage rules decide who reads what. */
const { VITE_ONLINE: ONLINE, VITE_FIREBASE_PROJECT_ID: projectId, VITE_FIREBASE_API_KEY: apiKey } = import.meta.env as Record<string, string | undefined>
let getToken: () => Promise<string | null> = async () => null
export const api: Api = ONLINE ? cloud(projectId ?? '', () => getToken()) : own
export const config = async (): Promise<Config> => (ONLINE ? { mode: projectId && apiKey ? 'signin' : 'locked' } : call('/config'))

/** Loads Google sign-in only on the published page. */
export async function signIn(onUser: (email: string | null) => void) {
  const [{ initializeApp }, auth] = await Promise.all([import('firebase/app'), import('firebase/auth')])
  const a = auth.getAuth(initializeApp({ projectId, apiKey, authDomain: `${projectId}.firebaseapp.com` }))
  getToken = async () => (a.currentUser ? a.currentUser.getIdToken() : null)
  auth.onAuthStateChanged(a, u => onUser(u?.email ?? null))
  const google = new auth.GoogleAuthProvider(); google.setCustomParameters({ prompt: 'select_account' })
  return { open: () => auth.signInWithPopup(a, google), close: () => auth.signOut(a) }
}
