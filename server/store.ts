import type { Store } from '../shared/store.ts'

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
