import { describe, expect, it } from 'vitest'
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet } from 'jose'
import { bestsOf, digest, formOf, outline } from '../server/garmin.ts'
import { isOwner } from '../server/auth.ts'
import { firestoreStore, localStore } from '../server/store.ts'
import { readState, writeState } from '../server/sync.ts'

const rec = (n: number, f: (i: number) => object) => Array.from({ length: n }, (_, i) => ({ timestamp: new Date(1e12 + i * 1000), distance: i * 2.5, enhancedSpeed: 2.5, heartRate: 140, cadence: 80, ...f(i) }))
describe('run files', () => {
  it('counts seconds per beat and pace after warm-up', () => {
    const { hist, stream } = digest(rec(1001, () => ({})))
    expect(hist!.f).toBe(140); expect(hist!.s).toEqual([1001]); expect(hist!.w[0]).toBe(641); expect(hist!.m[0] / hist!.w[0]).toBeCloseTo(2.5, 1)
    expect(stream.t.length).toBe(201)
  })
  it('leaves walking out of pace but keeps its heart-rate time', () => {
    const { hist } = digest(rec(1001, () => ({ cadence: 50 }))); expect(hist!.s[0]).toBe(1001); expect(hist!.w[0]).toBe(0)
  })
  it('does not count a pause as running', () => {
    const r = rec(100, i => ({ timestamp: new Date(1e12 + (i < 50 ? i : i + 600) * 1000) })); expect(digest(r).hist!.s[0]).toBe(100)
  })
  it('no heart rate gives null, not zeros', () => { expect(digest(rec(50, () => ({ heartRate: undefined }))).hist).toBe(null); expect(digest([]).hist).toBe(null) })
})
describe('run detail', () => {
  const at = (i: number, x: object = {}) => ({ timestamp: new Date(1e12 + i * 1000), ...x })
  it('finds the fastest kilometre inside a run', () => { // 1 km at 2.5 m/s, 1 km at 4 m/s, 1 km at 2.5 m/s
    let d = 0; const r = Array.from({ length: 1051 }, (_, i) => { if (i) d += i > 400 && i <= 650 ? 4 : 2.5; return at(i, { distance: d }) })
    expect(bestsOf(r)).toEqual({ 400: 100, 1000: 250, 1609: 494, 3000: 1050 })
  })
  it('counts a pause and ignores a GPS jump', () => {
    const pause = Array.from({ length: 401 }, (_, i) => at(i <= 200 ? i : i + 60, { distance: i * 2.5 })); expect(bestsOf(pause)[1000]).toBe(460)
    const jump = Array.from({ length: 401 }, (_, i) => at(i, { distance: i * 2.5 + (i > 200 ? 900 : 0) })); expect(bestsOf(jump)[1000]).toBeUndefined()
  })
  it('sorts time into pace zones', () => expect(digest(Array.from({ length: 100 }, (_, i) => at(i, { distance: i * 2.6, enhancedSpeed: i < 50 ? 2.6 : 2, heartRate: 140 }))).paces).toEqual([50, 50, 0, 0, 0, 0, 0, 0]))
  it('averages form while running and leaves out what is not measured', () => {
    const r = Array.from({ length: 400 }, (_, i) => at(i, i < 200 ? { cadence: 80, enhancedSpeed: 2.4, power: 280 } : { cadence: 50, enhancedSpeed: 1.2, power: 90 })); expect(formOf(r)).toEqual({ power: 280, stride: 0.9 })
  })
})
describe('route outline', () => {
  const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180)
  const loop = (lat: number, lon: number, size: number) => Array.from({ length: 900 }, (_, i) => ({ positionLat: semi(lat + size * Math.sin((i / 900) * 6.283)), positionLong: semi(lon + 2 * size * Math.cos((i / 900) * 6.283)) }))
  it('keeps the form only: same outline wherever and however big the loop was', () => {
    const a = outline(loop(0, 40, 0.01))!, b = outline(loop(0, -70, 0.02))!
    expect(a.length).toBe(600); expect(Math.max(...a)).toBeLessThanOrEqual(1000); expect(Math.min(...a)).toBe(0); expect(a.every((v, i) => Math.abs(v - b[i]) <= 1)).toBe(true)
  })
  it('has north at the top', () => { const s = outline(Array.from({ length: 50 }, (_, i) => ({ positionLat: semi(20 + i / 1000), positionLong: semi(77) })))!; expect(s[1]).toBe(1000); expect(s.at(-1)).toBe(0) })
  it('gives null without GPS or when standing still', () => { expect(outline(Array.from({ length: 100 }, () => ({})))).toBe(null); expect(outline(loop(20, 77, 0.00001))).toBe(null) })
})
describe('sign-in', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256'), other = await generateKeyPair('RS256')
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'a', alg: 'RS256' }] })
  const tok = (c: object, o: { iss?: string; aud?: string; exp?: string; key?: typeof privateKey } = {}) => new SignJWT({ email: 'me@example.com', email_verified: true, ...c }).setProtectedHeader({ alg: 'RS256', kid: 'a' }).setIssuer(o.iss ?? 'https://securetoken.google.com/p').setAudience(o.aud ?? 'p').setExpirationTime(o.exp ?? '1h').sign(o.key ?? privateKey)
  const ok = async (t: Promise<string>, owner = 'me@example.com') => isOwner(await t, keys, 'p', owner)
  it('lets only the owner in', async () => {
    expect(await ok(tok({}))).toBe(true); expect(await ok(tok({ email: 'you@example.com' }))).toBe(false)
    expect(await ok(tok({ email_verified: false }))).toBe(false); expect(await ok(tok({}), '')).toBe(false)
  })
  it('rejects forged, expired and foreign tokens', async () => {
    await expect(ok(tok({}, { key: other.privateKey }))).rejects.toThrow(); await expect(ok(tok({}, { exp: '-1h' }))).rejects.toThrow()
    await expect(ok(tok({}, { aud: 'q' }))).rejects.toThrow(); await expect(ok(tok({}, { iss: 'https://evil' }))).rejects.toThrow()
  })
})
describe('storage', () => {
  it('SQLite keeps documents and refuses an outdated save', async () => {
    const s = await localStore(':memory:'), a = await readState(s); a.settings.yearTarget = 1300
    expect((await writeState(s, a))!.rev).toBe(1); expect(await writeState(s, a)).toBe(null); expect((await readState(s)).settings.yearTarget).toBe(1300)
    await s.put('acts_2026', [1]); await s.put('actsX', [1]); expect(await s.list('acts_')).toEqual(['acts_2026'])
  })
  it('Firestore speaks its REST format', async () => {
    const db = new Map<string, unknown>(), seen: string[] = []
    const fake = (async (u: string, i: RequestInit) => {
      seen.push((i.headers as Record<string, string>).Authorization); const url = new URL(u), id = url.pathname.split('/maf')[1].slice(1)
      if (i.method === 'PATCH') { db.set(id, JSON.parse(i.body as string)); return Response.json({}) }
      if (!id) return Response.json({ documents: [...db.keys()].map(k => ({ name: 'x/maf/' + k })) })
      return db.has(id) ? Response.json(db.get(id)) : new Response('', { status: 404 })
    }) as unknown as typeof fetch
    const s = firestoreStore('T', fake); expect(await s.get('none')).toBe(null); await s.put('days_2027', [{ d: 'x' }]); expect(await s.get('days_2027')).toEqual([{ d: 'x' }])
    expect(await s.list('days_')).toEqual(['days_2027']); expect(new Set(seen)).toEqual(new Set(['Bearer T']))
  })
})
