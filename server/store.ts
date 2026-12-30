import { databaseId, firebase } from './config.ts'

/** Small key-value store of JSON documents. SQLite on your computer, Firestore online. */
export interface Store { get<T>(key: string): Promise<T | null>; put(key: string, value: unknown): Promise<void>; list(prefix: string): Promise<string[]> }

let sqlite: Promise<Store> | null = null
export function localStore(file = process.env.DB_FILE || 'data/maf-year.db'): Promise<Store> {
  return (sqlite ??= (async () => {
    const [{ DatabaseSync }, fs, path] = await Promise.all([import('node:sqlite'), import('node:fs'), import('node:path')])
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true })
    const db = new DatabaseSync(file)
    db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs (key TEXT PRIMARY KEY, json TEXT NOT NULL)')
    const get = db.prepare('SELECT json FROM docs WHERE key = ?')
    const put = db.prepare('INSERT INTO docs (key, json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json')
    const list = db.prepare('SELECT key FROM docs WHERE substr(key, 1, ?) = ? ORDER BY key')
    return {
      async get(k) { const r = get.get(k) as { json: string } | undefined; return r ? JSON.parse(r.json) : null },
      async put(k, v) { put.run(k, JSON.stringify(v)) },
      async list(p) { return (list.all(p.length, p) as { key: string }[]).map(r => r.key) },
    }
  })())
}

/** Acts as the signed-in owner, so Firestore's own rules protect the data as well. */
export function firestoreStore(idToken: string, fetcher: typeof fetch = fetch): Store {
  const root = `https://firestore.googleapis.com/v1/projects/${firebase.projectId}/databases/${databaseId}/documents/maf`
  const headers = { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' }
  const fail = async (r: Response) => { throw new Error(`Firestore answered ${r.status}. Check that the database exists and its rules allow your account.`) }
  return {
    async get(k) {
      const r = await fetcher(`${root}/${k}`, { headers })
      if (r.status === 404) return null
      if (!r.ok) return fail(r)
      const d = await r.json() as { fields?: { json?: { stringValue?: string } } }
      return JSON.parse(d.fields?.json?.stringValue ?? 'null')
    },
    async put(k, v) {
      const r = await fetcher(`${root}/${k}`, { method: 'PATCH', headers, body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(v) } } }) })
      if (!r.ok) await fail(r)
    },
    async list(prefix) {
      const out: string[] = []
      for (let page = ''; ;) {
        const r = await fetcher(`${root}?pageSize=300&mask.fieldPaths=none${page && `&pageToken=${encodeURIComponent(page)}`}`, { headers })
        if (!r.ok) await fail(r)
        const d = await r.json() as { documents?: { name: string }[]; nextPageToken?: string }
        for (const x of d.documents ?? []) { const id = x.name.split('/').at(-1)!; if (id.startsWith(prefix)) out.push(id) }
        if (!d.nextPageToken) return out.sort()
        page = d.nextPageToken
      }
    },
  }
}
