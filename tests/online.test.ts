import { describe, expect, it, vi } from 'vitest'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import fs from 'node:fs'
import { firestoreStore, remember, type Store } from '../shared/store.ts'
import { pass, protect, readAccount, readOwners, rulesFor } from '../server/google.ts'

/** A small Firestore that answers in the real one's format. */
function fake() {
  const db = new Map<string, unknown>(), seen: string[] = [], root = '/v1/projects/p/databases/(default)/documents'
  const f = (async (u: string, i: RequestInit) => {
    seen.push((i.headers as Record<string, string>).Authorization); const path = decodeURIComponent(new URL(u).pathname)
    if (path === `${root}:runQuery`) {
      const [lo, hi] = JSON.parse(i.body as string).structuredQuery.where.compositeFilter.filters.map((x: { fieldFilter: { value: { referenceValue: string } } }) => x.fieldFilter.value.referenceValue)
      const hits = [...db.keys()].map(k => `${root.slice(4)}/maf/${k}`).filter(n => n >= lo && n < hi); return Response.json(hits.length ? hits.map(name => ({ document: { name } })) : [{ readTime: 'x' }])
    }
    const id = path.slice(`${root}/maf/`.length)
    if (i.method === 'PATCH') { db.set(id, JSON.parse(i.body as string)); return Response.json({}) }
    return db.has(id) ? Response.json(db.get(id)) : new Response('', { status: 404 })
  }) as unknown as typeof fetch
  return { db, seen, f }
}
describe('online storage', () => {
  it('reads, writes and lists only what was asked for', async () => {
    const { f, seen } = fake(), s = firestoreStore('p', async () => 'T', f)
    expect(await s.get('none')).toBe(null); await s.put('days_2027', [{ d: 'x' }]); await s.put('stream_1', {}); expect(await s.get('days_2027')).toEqual([{ d: 'x' }])
    expect(await s.list('days_')).toEqual(['days_2027']); expect(await s.list('acts_')).toEqual([]); expect(new Set(seen)).toEqual(new Set(['Bearer T']))
  })
  it('says so when an account is refused', async () => { const s = firestoreStore('p', async () => 'T', (async () => new Response('', { status: 403 })) as never); await expect(s.get('meta')).rejects.toThrow('not allowed'); await expect(s.list('acts_')).rejects.toThrow('not allowed') })
  it('is not read or written twice by one job, but your own changes are always read again', async () => {
    const m = new Map<string, unknown>(), base: Store = { get: vi.fn(async k => m.get(k) ?? null) as never, put: vi.fn(async (k, v) => { m.set(k, v) }), list: vi.fn(async p => [...m.keys()].filter(k => k.startsWith(p))) }, s = remember(base)
    await s.put('acts_2027', [1]); expect(await s.list('acts_')).toEqual(['acts_2027']); const x = await s.get<number[]>('acts_2027'); x!.push(2); expect(await s.get('acts_2027')).toEqual([1])
    await s.put('acts_2027', [1]); expect(base.put).toHaveBeenCalledTimes(1); expect(base.get).toHaveBeenCalledTimes(0)
    await s.put('acts_2028', [3]); expect(await s.list('acts_')).toEqual(['acts_2027', 'acts_2028'])
    m.set('state', 'a'); expect(await s.get('state')).toBe('a'); m.set('state', 'b'); expect(await s.get('state')).toBe('b')
  })
})
describe('who may open the storage', () => {
  const template = fs.readFileSync('firestore.rules', 'utf8')
  it('are the accounts from the secrets, and nobody else', () => {
    const two = readOwners(' Me@Example.org ', 'other@example.org'); expect(two).toEqual(['me@example.org', 'other@example.org']); expect(readOwners('me@example.org, other@example.org', undefined)).toEqual(two)
    const r = rulesFor(template, two); expect(r).toContain("in ['me@example.org', 'other@example.org']"); expect(r).not.toContain('you@example.com'); expect(r).toContain('email_verified == true'); expect(r).toContain('allow read, write: if false')
  })
  it('cannot be widened by a strange secret', () => { for (const bad of [[], ["a'||true||'@x.com"], ['*'], ['nobody']]) expect(() => rulesFor(template, bad)).toThrow(); expect(() => rulesFor('allow read: if true', ['a@b.com'])).toThrow() })
  it('is set before data is written, and only when it changed', async () => {
    const calls: string[] = [], live = { rules: '' }
    const f = (async (u: string, i: RequestInit) => {
      calls.push(i.method!); if (i.method === 'GET' && u.endsWith('cloud.firestore')) return live.rules ? Response.json({ rulesetName: 'projects/p/rulesets/1' }) : new Response('', { status: 404 })
      if (i.method === 'GET') return Response.json({ source: { files: [{ content: live.rules }] } })
      const b = JSON.parse(i.body as string); if (b.source) live.rules = b.source.files[0].content; return Response.json({ name: 'projects/p/rulesets/1' })
    }) as unknown as typeof fetch
    expect(await protect('p', 'A', async () => 'T', f)).toBe(true); expect(calls).toEqual(['GET', 'POST', 'POST']); calls.length = 0
    expect(await protect('p', 'A', async () => 'T', f)).toBe(false); expect(calls).toEqual(['GET', 'GET']); calls.length = 0
    expect(await protect('p', 'B', async () => 'T', f)).toBe(true); expect(calls).toEqual(['GET', 'GET', 'POST', 'PATCH'])
    await expect(protect('p', 'C', async () => 'T', (async () => new Response('', { status: 403 })) as never)).rejects.toThrow('refused')
  })
})
describe('the service account', () => {
  it('signs in with its own key, once an hour', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), a = { project_id: 'p', client_email: 'job@p.example', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string }
    expect(readAccount(JSON.stringify(a))).toEqual(a); expect(readAccount('{')).toBe(null); expect(readAccount('{}')).toBe(null)
    const f = vi.fn(async (_u: string, i: RequestInit) => { const [h, b, s] = (i.body as URLSearchParams).get('assertion')!.split('.'); expect(createVerify('sha256').update(`${h}.${b}`).verify(publicKey, s, 'base64url')).toBe(true); expect(JSON.parse(Buffer.from(b, 'base64url').toString())).toMatchObject({ iss: 'job@p.example', aud: 'https://oauth2.googleapis.com/token' }); return Response.json({ access_token: 'tok', expires_in: 3600 }) })
    const t = pass(a, f as never); expect(await t()).toBe('tok'); expect(await t()).toBe('tok'); expect(f).toHaveBeenCalledTimes(1)
  })
})
