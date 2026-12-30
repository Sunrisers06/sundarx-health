import fs from 'node:fs'
import path from 'node:path'
import { fileOf, type Store } from '../shared/store.ts'

/** The data repository as files on disk. */
export function fileStore(dir: string): Store {
  return {
    async get(k) { try { return JSON.parse(fs.readFileSync(path.join(dir, fileOf(k)), 'utf8')) } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e } },
    async put(k, v) { const f = path.join(dir, fileOf(k)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)) },
    async list(p) {
      const runs = p.startsWith('stream_'), at = path.join(dir, runs ? 'data/runs' : 'data')
      return !fs.existsSync(at) ? [] : fs.readdirSync(at).filter(f => f.endsWith('.json')).map(f => (runs ? 'stream_' : '') + f.slice(0, -5)).filter(k => k.startsWith(p)).sort()
    },
  }
}
