import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { AppState } from '../shared/types.ts'
import type { Store } from '../shared/store.ts'
import type { Meta } from '../shared/data.ts'
import { fileStore } from './files.ts'

/* Your data is on this computer and in the private data repository on GitHub. This keeps the two the same.
   It works once `npm run online` has copied that repository to data/online. */
export const DIR = path.resolve(process.env.DB_FILE ? path.dirname(process.env.DB_FILE) : 'data', 'online')
export const linked = () => fs.existsSync(path.join(DIR, '.git'))
const run = promisify(execFile)
export const git = async (...a: string[]) => (await run('git', a, { cwd: DIR, timeout: 90_000, windowsHide: true, maxBuffer: 1e8, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })).stdout.trim()

type Json = Record<string, unknown>
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), isObj = (x: unknown): x is Json => !!x && typeof x === 'object' && !Array.isArray(x)
/** Joins changes made on the phone and on the computer since they last met. Where both changed the same thing, the phone's change stays. */
export function join3(base: unknown, here: unknown, there: unknown): unknown {
  if (same(here, there) || same(here, base)) return there
  if (same(there, base)) return here
  if (!isObj(here) || !isObj(there)) return there
  const b = isObj(base) ? base : {}, out: Json = {}
  for (const k of new Set([...Object.keys(there), ...Object.keys(here)])) { const v = join3(b[k], here[k], there[k]); if (v !== undefined) out[k] = v }
  return out
}
/** Copies both ways between this computer (`a`) and the data repository (`b`). */
export async function meet(a: Store, b: Store) {
  for (const [prefix, id] of [['acts_', 'id'], ['days_', 'd']] as const)
    for (const k of new Set([...await a.list(prefix), ...await b.list(prefix)])) {
      const mine = await a.get<Json[]>(k) ?? [], theirs = await b.get<Json[]>(k) ?? [], all = new Map(theirs.map(x => [x[id], x]))
      for (const x of mine) all.set(x[id], { ...all.get(x[id]), ...x })
      const out = [...all.values()]
      if (!same(out, mine)) await a.put(k, out)
      if (!same(out, theirs)) await b.put(k, out)
    }
  const [mine, theirs] = [new Set(await a.list('stream_')), new Set(await b.list('stream_'))]
  for (const k of mine) if (!theirs.has(k)) await b.put(k, await a.get(k))
  for (const k of theirs) if (!mine.has(k)) await a.put(k, await b.get(k))
  if (!await b.get('meta')) await b.put('meta', await a.get('meta'))
  // Both have the same days now, so the older years need to be read from Garmin on one side only.
  const [x, y] = [await a.get<Partial<Meta>>('meta'), await b.get<Partial<Meta>>('meta')], far = (m: Partial<Meta> | null, o: Partial<Meta> | null) => !!m?.back && ((m.healthV ?? 0) > (o?.healthV ?? 0) || (m.healthV === o?.healthV && m.back < (o?.back ?? '9')))
  if (far(x, y)) await b.put('meta', { ...y, healthV: x!.healthV, back: x!.back })
  else if (x && far(y, x)) await a.put('meta', { ...x, healthV: y!.healthV, back: y!.back })

  const here = await a.get<AppState>('state'), there = await b.get<AppState>('state'), bare = (s: AppState | null) => s && { ...s, rev: 0 }
  const both = here && there ? join3(await a.get('met'), bare(here), bare(there)) as AppState : bare(here ?? there)
  if (!both) return
  // The number goes up only for the side that gets something new, so an open page elsewhere can go on saving.
  const h = here?.rev ?? 0, t = there?.rev ?? 0, asHere = same(both, bare(here)), asThere = same(both, bare(there))
  const rev = (asHere && asThere) || (asHere && h > t) || (asThere && t > h) ? Math.max(h, t) : Math.max(h, t) + 1, next = { ...both, rev }
  if (!same(next, here)) await a.put('state', next)
  if (!same(next, there)) await b.put('state', next)
  if (!same(await a.get('met'), both)) await a.put('met', both)
}

let checked = false
/** Health data goes only to a private repository. A stranger must get "not found" for it. */
async function hidden() {
  if (checked) return true
  const repo = /github\.com[/:](.+?)(?:\.git)?$/.exec(await git('remote', 'get-url', 'origin'))?.[1]
  const r = repo && await fetch(`https://api.github.com/repos/${repo}`, { signal: AbortSignal.timeout(15_000) })
  if (!r || r.status !== 404) throw new Error(r && r.ok ? 'The data repository is public. Nothing was sent. Make it private on GitHub.' : 'Could not check that the data repository is private. Nothing was sent.')
  return checked = true
}
export async function mirror(a: Store, check: () => Promise<unknown> = hidden) {
  if (!linked()) return
  await check()
  for (let i = 0; ; i++) {
    await git('fetch', '-q', 'origin', 'main'); await git('reset', '-q', '--hard', 'origin/main') // this copy is only a stopover: SQLite keeps your data
    await meet(a, fileStore(DIR))
    await git('add', '-A', 'data')
    if (!await git('status', '--porcelain')) return
    await git('commit', '-qm', 'From my computer')
    try { return void await git('push', '-q', 'origin', 'HEAD:main') } catch (e) { if (i === 2) throw e } // GitHub changed meanwhile: meet again
  }
}
