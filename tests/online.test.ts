import { describe, expect, it, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { cleanKey, hub, whyRefused } from '../shared/github.ts'
import { fileOf, type Store } from '../shared/store.ts'
import { readState, writeState } from '../shared/data.ts'
import { fileStore } from '../server/files.ts'
import { join3, meet } from '../server/mirror.ts'

const memory = (): Store & { all: Map<string, string> } => { const all = new Map<string, string>(); return { all, async get(k) { const v = all.get(k); return v ? JSON.parse(v) : null }, async put(k, v) { all.set(k, JSON.stringify(v)) }, async list(p) { return [...all.keys()].filter(k => k.startsWith(p)).sort() } } }
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sx-'))

/** A small GitHub that answers in the real one's format. */
function fake(o: { private?: boolean; status?: number } = {}) {
  const files = new Map<string, { text: string; sha: string }>(), log: string[] = []; let n = 0, clash = 0
  const f = (async (u: string, i: RequestInit) => {
    const h = i.headers as Record<string, string>, p = new URL(u).pathname.replace('/repos/me/x-data', ''), m = i.method ?? 'GET'; log.push(`${m} ${p}`)
    expect(h.Authorization).toBe('Bearer K'); expect(i.cache).toBe('no-store')
    if (o.status) return new Response('{}', { status: o.status })
    if (!p) return Response.json({ private: o.private ?? true })
    if (p === '/contents/data') return Response.json([...files.keys()].filter(k => /^data\/[^/]+$/.test(k)).map(k => ({ name: k.slice(5), type: 'file' })).concat({ name: 'runs', type: 'dir' }))
    const k = p.slice('/contents/'.length), have = files.get(k)
    if (m === 'PUT') { const b = JSON.parse(i.body as string); if (clash-- > 0 || b.sha !== have?.sha) return new Response('{}', { status: 409 }); files.set(k, { text: Buffer.from(b.content, 'base64').toString(), sha: `s${++n}` }); return Response.json({}) }
    return !have ? new Response('{}', { status: 404 }) : h.Accept.includes('raw') ? new Response(have.text) : Response.json({ sha: have.sha })
  }) as unknown as typeof fetch
  return { files, log, h: hub('me/x-data', () => 'K', f), clash: (x: number) => { clash = x } }
}
describe('the data repository', () => {
  it('keeps documents as files, also with other letters in them', async () => {
    const { h, files } = fake(), s = h.store; expect(await s.get('state')).toBe(null)
    await s.put('state', { name: 'Å दौड़ 🏃' }); await s.put('state', { name: 'दौड़', big: 'x'.repeat(20000) }); expect(await s.get('state')).toMatchObject({ name: 'दौड़' })
    await s.put('stream_12', { t: [] }); await s.put('acts_2027', []); expect([...files.keys()]).toEqual(['data/state.json', 'data/runs/12.json', 'data/acts_2027.json']); expect(await s.list('acts_')).toEqual(['acts_2027'])
    for (const bad of ['../x', 'a/b', '']) expect(() => fileOf(bad)).toThrow()
  })
  it('tries again when the update job saves at the same moment', async () => { const a = fake(); a.clash(2); await a.h.store.put('state', 1); expect(await a.h.store.get('state')).toBe(1); a.clash(9); await expect(a.h.store.put('state', 2)).rejects.toThrow('not saved') }, 15000)
  it('opens only with a good key, and only when it is private', async () => {
    await expect(fake({ status: 401 }).h.enter()).rejects.toThrow('This key does not work'); await expect(fake({ status: 404 }).h.enter()).rejects.toThrow('cannot open x-data'); await expect(fake({ status: 403 }).h.enter()).rejects.toThrow('Read and write')
    await expect(fake({ private: false }).h.enter()).rejects.toThrow('is public'); await expect(fake().h.enter()).resolves.toBe(undefined)
  })
})
describe('a key copied to the phone', () => {
  const key = 'github_pat_' + 'A1b2C3d4E5f6G7h8I9j0K1_' + 'x'.repeat(59)
  it('is found in what was pasted', () => { expect(key.length).toBe(93); for (const s of [key, ` ${key}\n`, `${key.slice(0, 40)}\r\n${key.slice(40)}`, `\u200b${key}\u2060\ufeff`, `My key: "${key}"`, `*${key}*`, `${key} sent from my PC`, `${key.slice(0, 60)}\n${key.slice(60)}\nsent from my PC`]) expect(cleanKey(s)).toBe(key); expect(cleanKey(' abc ')).toBe('abc') })
  it('says what is wrong with it', () => { expect(whyRefused(key.slice(0, 50))).toContain('50 of 93'); expect(whyRefused('hello')).toContain('not your login key'); expect(whyRefused(key)).toContain('does not accept') })
})
describe('phone and computer', () => {
  it('join their changes, and the phone wins only where both changed the same', () => {
    const base = { a: 1, b: { x: 1, y: 1 }, days: [2], gone: 1 }
    expect(join3(base, { ...base, b: { x: 2, y: 1 } }, { ...base, b: { x: 1, y: 3 }, days: [3] })).toEqual({ a: 1, b: { x: 2, y: 3 }, days: [3], gone: 1 })
    expect(join3(base, { ...base, a: 5 }, { ...base, a: 7 })).toMatchObject({ a: 7 }); const { gone: _, ...less } = base; expect(join3(base, less, base)).toEqual(less); expect(join3(base, base, less)).toEqual(less)
  })
  it('end up with the same data, and then have nothing left to copy', async () => {
    const pc = memory(), dir = temp(), web = fileStore(dir)
    await pc.put('acts_2027', [{ id: 1, km: 5, hist: { a: 1 } }, { id: 2, km: 3 }]); await web.put('acts_2027', [{ id: 1, km: 5, name: 'x' }, { id: 3, km: 8 }]); await pc.put('days_2027', [{ d: '2027-01-01', sleep: 6 }]); await pc.put('stream_1', { t: [1] }); await web.put('stream_3', { t: [3] }); await pc.put('meta', { full: true })
    const st = await readState(pc); st.settings.yearTarget = 1200; await writeState(pc, st); await meet(pc, web)
    for (const s of [pc, web]) { expect((await s.get<{ id: number }[]>('acts_2027'))!.map(a => a.id).sort()).toEqual([1, 2, 3]); expect(await s.list('stream_')).toEqual(['stream_1', 'stream_3']); expect((await readState(s)).settings.yearTarget).toBe(1200) }
    expect(await web.get('acts_2027')).toContainEqual({ id: 1, km: 5, name: 'x', hist: { a: 1 } }); expect(await web.get('meta')).toEqual({ full: true })
    const put = [vi.spyOn(pc, 'put'), vi.spyOn(web, 'put')]; await meet(pc, web); for (const p of put) expect(p).not.toHaveBeenCalled()
    // older years read on one side count for the other
    const m = { full: true, daysThrough: '2027-01-01', lastSync: null, profile: {} }; await pc.put('meta', { ...m, healthV: 2, back: '2020-01-01' }); await web.put('meta', { ...m, daysThrough: '2027-01-02' }); await meet(pc, web)
    expect(await web.get('meta')).toEqual({ ...m, daysThrough: '2027-01-02', healthV: 2, back: '2020-01-01' }); await web.put('meta', { ...m, healthV: 2, back: '2019-01-01' }); await meet(pc, web); expect(await pc.get('meta')).toMatchObject({ back: '2019-01-01' })
    // the phone changes one thing, the computer another
    const a = await readState(web); a.settings.sleepGoal = 7; await writeState(web, a); const b = await readState(pc); b.settings.yearTarget = 1300; const saved = await writeState(pc, b); await meet(pc, web)
    for (const s of [pc, web]) expect((await readState(s)).settings).toMatchObject({ sleepGoal: 7, yearTarget: 1300 }); expect((await readState(pc)).rev).toBeGreaterThan(saved!.rev)
    // a change on one side only must not disturb a page that is open there
    const c = await readState(pc); c.settings.yearTarget = 1400; const last = await writeState(pc, c); await meet(pc, web); expect((await readState(pc)).rev).toBe(last!.rev); expect(await readState(web)).toEqual(await readState(pc)); fs.rmSync(dir, { recursive: true })
  })
  it('meet through a repository, also when GitHub changed in between', async () => {
    const root = temp(), bare = path.join(root, 'bare.git'), sh = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: 'pipe' })
    fs.mkdirSync(path.join(root, 'online')); sh(root, 'init', '-q', '--bare', '-b', 'main', bare); vi.stubEnv('DB_FILE', path.join(root, 'x.db')); vi.resetModules(); const { mirror, DIR } = await import('../server/mirror.ts')
    const who = (d: string) => { sh(d, 'config', 'user.name', 't'); sh(d, 'config', 'user.email', 't@example.com'); sh(d, 'config', 'core.autocrlf', 'false') }
    sh(DIR, 'init', '-q', '-b', 'main'); who(DIR); sh(DIR, 'remote', 'add', 'origin', bare); fs.writeFileSync(path.join(DIR, 'README.md'), 'x'); sh(DIR, 'add', '-A'); sh(DIR, 'commit', '-qm', 'a'); sh(DIR, 'push', '-q', 'origin', 'main')
    const pc = memory(); await pc.put('acts_2027', [{ id: 1 }]); await mirror(pc, async () => {})
    const job = path.join(root, 'job'); sh(root, 'clone', '-q', bare, job); who(job); const w = fileStore(job); expect(await w.get('acts_2027')).toEqual([{ id: 1 }])
    await w.put('acts_2027', [{ id: 1 }, { id: 2 }]); sh(job, 'add', '-A'); sh(job, 'commit', '-qm', 'b'); sh(job, 'push', '-q'); await pc.put('acts_2026', [{ id: 9 }]); await mirror(pc, async () => {})
    expect(await pc.get('acts_2027')).toEqual([{ id: 1 }, { id: 2 }]); sh(job, 'pull', '-q'); expect(await w.get('acts_2026')).toEqual([{ id: 9 }])
    await expect(mirror(pc, async () => { throw new Error('The data repository is public.') })).rejects.toThrow('public'); vi.unstubAllEnvs(); fs.rmSync(root, { recursive: true, force: true })
  }, 30000)
})
