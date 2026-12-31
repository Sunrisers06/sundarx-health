import { describe, expect, it, vi } from 'vitest'
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from 'node:crypto'
import { authorization, encrypt, info, remind, test as sendTest, validDevice } from '../server/push.ts'
import { addDevice } from '../shared/devices.ts'
import { catchUp } from '../server/sync.ts'
import { readState, writeState } from '../shared/data.ts'
import type { Store } from '../shared/store.ts'
import { clockIn, cronAt, due, evening, morning } from '../shared/remind.ts'
import { defaultState } from '../shared/defaults.ts'
import { buildPlan } from '../shared/plan.ts'
import { sampleData, sampleShape, sampleStream } from '../shared/sample.ts'
import { FLOW_V, flowOf } from '../shared/mafview.ts'
import { routes, signature } from '../shared/routematch.ts'
import { runsOf } from '../shared/maf.ts'

const un = (s: string) => Buffer.from(s, 'base64url')
const memory = (): Store & { all: Map<string, string> } => { const all = new Map<string, string>(); return { all, async get(k) { const v = all.get(k); return v ? JSON.parse(v) : null }, async put(k, v) { all.set(k, JSON.stringify(v)) }, async list(p) { return [...all.keys()].filter(k => k.startsWith(p)).sort() } } }
function phone(host = 'fcm.googleapis.com', path = 'a') { const e = createECDH('prime256v1'); e.generateKeys(); const auth = Buffer.alloc(16, 7); return { e, auth, sub: { endpoint: `https://${host}/fcm/send/${path}`, keys: { p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } } } }
/** What a browser does with a message. */
function open(body: Uint8Array, p: ReturnType<typeof phone>) {
  const b = Buffer.from(body), salt = b.subarray(0, 16), from = b.subarray(21, 21 + b[20]), text = b.subarray(21 + b[20]), k = (i: Buffer, s: Buffer, n: string | Buffer, len: number) => Buffer.from(hkdfSync('sha256', i, s, n, len))
  const ikm = k(p.e.computeSecret(from), p.auth, Buffer.concat([Buffer.from('WebPush: info\0'), p.e.getPublicKey(), from]), 32), d = createDecipheriv('aes-128-gcm', k(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), k(ikm, salt, 'Content-Encoding: nonce\0', 12))
  d.setAuthTag(text.subarray(-16)); const out = Buffer.concat([d.update(text.subarray(0, -16)), d.final()]); expect(out.at(-1)).toBe(2); return out.subarray(0, -1).toString()
}

describe('push messages', () => {
  it('match the example in RFC 8291, Appendix A', () => {
    const body = encrypt('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, un('DGv6ra1nlYgDCS1FRnbzlw'), un('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'))
    expect(body.toString('base64url')).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
  })
  it('can be read by the device only', () => { const p = phone(), body = encrypt('Easy run, 3 km – ok', { p256dh: p.sub.keys.p256dh, auth: p.sub.keys.auth }); expect(open(body, p)).toBe('Easy run, 3 km – ok'); expect(() => open(body, phone())).toThrow() })
  it('are signed for the push service, without a person in them', async () => {
    const s = memory(), { key } = await info(s), v = JSON.parse(s.all.get('vapid')!), [, t, k] = /^vapid t=(\S+), k=(\S+)$/.exec(authorization(v, 'https://fcm.googleapis.com/fcm/send/x', undefined, 0))!, [h, b, sig] = t.split('.')
    expect(k).toBe(key); expect((await info(s)).key).toBe(key); expect(JSON.parse(un(b).toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: 43200, sub: 'https://example.com' })
    const pub = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: un(k).subarray(1, 33).toString('base64url'), y: un(k).subarray(33).toString('base64url') }, format: 'jwk' })
    expect(verify('sha256', Buffer.from(`${h}.${b}`), { key: pub, dsaEncoding: 'ieee-p1363' }, un(sig))).toBe(true)
  })
  it('use one key, also when two windows ask at once', async () => { const s = memory(), [a, b] = await Promise.all([info(s), info(s)]); expect(a.key).toBe(b.key); expect(JSON.parse(s.all.get('vapid')!).publicKey).toBe(a.key) })
  it('go only to known push services', () => {
    const ok = (host: string) => !!validDevice({ sub: phone(host).sub, tz: 'Asia/Kolkata' })
    for (const h of ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-pn1p.notify.windows.com']) expect(ok(h), h).toBe(true)
    for (const h of ['localhost', '169.254.169.254', 'evil.com', 'fcm.googleapis.com.evil.com', 'evilnotify.windows.com', 'fcm.googleapis.com:8443', 'me@fcm.googleapis.com']) expect(ok(h), h).toBe(false)
    const s = phone().sub; expect(validDevice({ sub: { ...s, endpoint: s.endpoint.replace('https', 'http') }, tz: 'Asia/Kolkata' })).toBe(null); expect(validDevice({ sub: s, tz: 'Moon/Base' })).toBe(null); expect(validDevice({ sub: { ...s, keys: { ...s.keys, auth: 'x' } }, tz: 'UTC' })).toBe(null); expect(validDevice(null)).toBe(null); expect(validDevice({ sub: s })).toBe(null)
  })
  it('forget a device that is gone, and keep one that only failed', async () => {
    const s = memory(); for (const p of ['a', 'b', 'c']) await addDevice(s, validDevice({ sub: phone('fcm.googleapis.com', p).sub, tz: 'UTC' })!)
    const f = vi.fn(async (u: unknown) => new Response(null, { status: String(u).endsWith('a') ? 201 : String(u).endsWith('b') ? 410 : 500 })); vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await sendTest(s, undefined, f as never)).toEqual({ sent: 1, failed: 2 }); expect((await info(s)).devices).toBe(2)
  })
})

describe('when a reminder goes out', () => {
  it('uses your own clock', () => { const t = new Date('2027-01-31T20:15:00Z'); expect(clockIn('Asia/Kolkata', t)).toEqual({ day: '2027-02-01', min: 105 }); expect(clockIn('UTC', t)).toEqual({ day: '2027-01-31', min: 1215 }); expect(clockIn('UTC', new Date('2027-01-31T00:05:00Z')).min).toBe(5) })
  it('becomes a daily GitHub schedule in UTC', () => { const t = new Date('2026-12-31T11:00:00Z'); expect(cronAt('Asia/Calcutta', '07:00', t)).toBe('30 1 * * *'); expect(cronAt('America/New_York', '07:00', t)).toBe('0 12 * * *'); expect(cronAt('Pacific/Auckland', '07:00', t)).toBe('0 18 * * *') })
  it('is once a day, from its time until two hours later', () => {
    const r = { morning: '07:00', evening: '21:30' }, at = (min: number) => ({ day: '2027-02-01', min })
    expect(due(r, at(419), {})).toEqual([]); expect(due(r, at(420), {})).toEqual(['morning']); expect(due(r, at(539), {})).toEqual(['morning']); expect(due(r, at(540), {})).toEqual([]); expect(due(r, at(430), { morning: '2027-02-01' })).toEqual([]); expect(due(r, at(430), { morning: '2027-01-31' })).toEqual(['morning'])
    expect(due(r, at(1290), {})).toEqual(['evening']); expect(due({ evening: '21:30' }, at(430), {})).toEqual([]); expect(due(undefined, at(430), {})).toEqual([])
  })
  const ctx = (today: string) => { const state = defaultState(), d = sampleData('2027-02-10'), acts = d.activities.filter(a => a.start.slice(0, 10) < today); return { acts, days: d.days, state, today, plan: buildPlan(state.settings, state.plan, runsOf(acts), today) } }
  it('names the run of the day, a day off, or nothing', () => {
    expect(morning(ctx('2027-02-10'))).toMatchObject({ title: expect.stringMatching(/, [\d.]+ km$/), body: expect.stringMatching(/^About \d+ minutes, \d+ to \d+ bpm\.$/) }); expect(morning(ctx('2027-02-08'))!.title).toBe('Day off today')
    const c = ctx('2027-02-10'); expect(morning({ ...c, acts: [{ ...c.acts[0], start: '2027-02-10 06:00:00', km: 5 }, ...c.acts] })).toBe(null); expect(morning({ ...c, today: '2026-12-01' })).toBe(null)
    c.state.plan.pauses = [{ from: '2027-02-09', to: '2027-02-12' }]; expect(morning({ ...c, plan: buildPlan(c.state.settings, c.state.plan, [], '2027-02-10') })).toBe(null)
  })
  it('asks for the watch at night, and for the review on Sunday', () => { expect(evening(ctx('2027-02-10'))).toMatchObject({ title: 'Wear your watch tonight', body: expect.stringContaining('Tomorrow: ') }); expect(evening(ctx('2027-02-07'))).toMatchObject({ title: 'Your week is ready', url: '/#/review' }) })
  it('is sent once, tried again after a failure, and only when switched on', async () => {
    const s = memory(), p = phone(), at = new Date('2027-02-10T07:10:00Z'), d = sampleData('2027-02-09'); await s.put('acts_2027', d.activities); await s.put('days_2027', d.days); await addDevice(s, validDevice({ sub: p.sub, tz: 'UTC' })!)
    let status = 201; const got: string[] = [], f = (async (_u: unknown, o: RequestInit) => { if (status < 300) got.push(open(o.body as Uint8Array, p)); return new Response(null, { status }) }) as typeof fetch
    expect(await remind(s, at, f)).toEqual([]); const st = await readState(s); st.settings.remind = { morning: '07:00' }; await writeState(s, st)
    status = 503; vi.spyOn(console, 'error').mockImplementation(() => {}); expect(await remind(s, at, f)).toEqual([]); status = 201; expect(await remind(s, at, f)).toEqual(['morning']); expect(await remind(s, at, f)).toEqual([])
    expect(got.length).toBe(1); expect(JSON.parse(got[0])).toMatchObject({ tag: 'morning', url: '/#/today' }); expect((await readState(s)).rev).toBe(1)
  })
})

describe('route outlines', () => {
  it('are filled in for runs read before, without asking Garmin', async () => {
    const s = memory(), run = (id: number, x = {}) => ({ id, typeKey: 'running', start: '2026-05-01 07:00:00', km: 5, hist: null, ...x }), shape = sampleShape(1)
    await s.put('acts_2026', [run(1), run(2), run(3, { hist: undefined }), run(4, { sig: 'old' }), run(5, { typeKey: 'walking' })]); await s.put('stream_1', { shape }); await catchUp(s)
    expect((await s.get<{ sig?: string }[]>('acts_2026'))!.map(a => a.sig)).toEqual([signature(shape), '', undefined, 'old', undefined]); expect(signature(shape).length).toBe(100)
  })
  it('come with the heart-rate flow, which is added to runs that already had an outline', async () => {
    const s = memory(), run = (id: number, x = {}) => ({ id, typeKey: 'running', start: '2026-05-01 07:00:00', km: 5, hist: null, ...x }), st = sampleStream(1, 6, 140)
    await s.put('acts_2026', [run(1, { sig: 'old' }), run(2, { sig: 'old', flow: { v: FLOW_V, up: [1] } }), run(3)]); await s.put('stream_1', st); await catchUp(s)
    const [a, b, c] = (await s.get<{ sig?: string; flow?: unknown }[]>('acts_2026'))!; expect(a).toMatchObject({ sig: 'old', flow: flowOf(st) }); expect(b.flow).toEqual({ v: FLOW_V, up: [1] }); expect(c).toMatchObject({ sig: '', flow: null })
  })
  it('repeat in the sample data', () => { const g = routes(sampleData('2026-12-30').activities); expect(g.length).toBeGreaterThan(1); expect(g[0].runs.length).toBeGreaterThan(10) })
})
