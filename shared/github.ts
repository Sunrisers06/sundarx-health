import { fileOf, type Store } from './store.ts'

export class HubError extends Error { constructor(message: string, public status: number) { super(message) } }
export interface Run { id: number; status: string; conclusion: string | null; updated_at: string }
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const utf8 = (s: string) => { let out = ''; const b = new TextEncoder().encode(s); for (let i = 0; i < b.length; i += 8192) out += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(out) }

/** The key out of whatever was pasted. Chat apps add line breaks, hidden characters or words around it. */
export function cleanKey(typed: string) {
  const seen = typed.normalize('NFKC').replace(/[^\s\x21-\x7e]/g, ''), whole = /github_pat_\w{82,}/.exec(seen)?.[0]
  if (whole) return whole
  const joined = seen.replace(/\s/g, '') // a key broken over two lines; what follows it is not part of it
  return /github_pat_\w{1,82}|gh[a-z]_\w+/.exec(joined)?.[0] ?? joined
}
/** What is wrong with a key that GitHub refused, as far as its shape tells. */
export function whyRefused(key: string) {
  if (!/^(github_pat_|gh[a-z]_)/.test(key)) return 'This is not your login key. It starts with github_pat_'
  if (key.startsWith('github_pat_') && key.length < 93) return `This key is cut off: ${key.length} of 93 characters arrived. Copy all of it again.`
  return 'GitHub does not accept this key. One letter may have changed on the way, or the key was deleted or has expired.'
}
/** The private data repository, read and changed with your own key. */
export function hub(repo: string, key: () => string, fetcher: typeof fetch = (...a) => fetch(...a)) {
  const name = repo.split('/')[1]
  const ask = async (path: string, init: RequestInit = {}, accept = 'application/vnd.github+json') => {
    // no-store: GitHub lets browsers keep answers for a minute, and an old plan would then overwrite a new one.
    const r = await fetcher(`https://api.github.com/repos/${repo}${path}`, { ...init, cache: 'no-store', headers: { Authorization: `Bearer ${key()}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
    if (r.status === 401) throw new HubError('This key does not work, or it has expired.', 401)
    if (r.status === 403 || r.status === 429) throw new HubError(r.headers.get('x-ratelimit-remaining') === '0' ? 'GitHub asks for a break. Try again in an hour.' : `This key needs "Read and write" for Contents and Actions of ${name}.`, r.status)
    if (r.status >= 500) throw new HubError('GitHub is not responding. Try again later.', r.status)
    return r
  }
  const store: Store = {
    async get(k) {
      const r = await ask(`/contents/${fileOf(k)}`, {}, 'application/vnd.github.raw+json')
      if (r.status === 404) return null
      if (!r.ok) throw new HubError(`GitHub answered ${r.status}. Try again later.`, r.status)
      return await r.json()
    },
    async put(k, v) {
      for (let i = 0; ; i++) {
        const old = await ask(`/contents/${fileOf(k)}`), sha = old.ok ? (await old.json() as { sha: string }).sha : undefined
        const r = await ask(`/contents/${fileOf(k)}`, { method: 'PUT', body: JSON.stringify({ message: `Change ${k}`, content: utf8(JSON.stringify(v)), sha }) })
        if (r.ok) return
        // 409: the update job saved something at the same moment.
        if (r.status !== 409 || i === 3) throw new HubError(`GitHub answered ${r.status}. The change was not saved.`, r.status)
        await wait(400 * (i + 1))
      }
    },
    async list(prefix) {
      const r = await ask('/contents/data')
      if (r.status === 404) return []
      return (await r.json() as { name: string; type: string }[]).filter(x => x.type === 'file' && x.name.startsWith(prefix) && x.name.endsWith('.json')).map(x => x.name.slice(0, -5)).sort()
    },
  }
  const runs = async (query: string) => { const r = await ask(`/actions/workflows/update.yml/runs?${query}`); return r.ok ? (await r.json() as { workflow_runs: Run[] }).workflow_runs : [] }
  return {
    store,
    /** Checks a key when you log in. Data in a public repository is never opened, so you notice the mistake. */
    async enter() {
      const r = await ask('')
      if (!r.ok) throw new HubError(`This key cannot open ${name}. Choose that repository when you make the key.`, r.status)
      if (!(await r.json() as { private: boolean }).private) throw new HubError(`${name} is public. Make it private first, in its Settings on GitHub.`, 403)
      if (!(await ask('/contents/data')).ok) throw new HubError(`${name} has no data yet. Open the app on your computer first.`, 404)
    },
    last: async () => (await runs('status=success&per_page=1'))[0] as Run | undefined,
    newest: async () => (await runs('per_page=1'))[0] as Run | undefined,
    async start() { const r = await ask('/actions/workflows/update.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main' }) }); if (!r.ok) throw new HubError('The update job was not found in the data repository.', r.status) },
  }
}
