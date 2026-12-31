import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign, type webcrypto } from 'node:crypto'
import { buildPlan } from '../shared/plan.ts'
import { runsOf } from '../shared/maf.ts'
import { clockIn, due, evening, morning, type Kind, type Message } from '../shared/remind.ts'
import { withSleep } from '../shared/track.ts'
import { load, readState } from '../shared/data.ts'
import { devices, dropDevice, type Device } from '../shared/devices.ts'
import type { Store } from '../shared/store.ts'

/* Reminders as web push, with Node's own crypto. The text is encrypted for the device, so the push service cannot read it (RFC 8291). */

interface Vapid { publicKey: string; privateKey: webcrypto.JsonWebKey }
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url'), un64 = (s: string) => Buffer.from(s, 'base64url')
const SERVICES = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/]

/** Only addresses of the known browser push services, so nobody can point the server somewhere else. */
export function validDevice(b: unknown): Device | null {
  const x = b as { sub?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }; tz?: unknown } | null, e = x?.sub?.endpoint, p = x?.sub?.keys?.p256dh, a = x?.sub?.keys?.auth, tz = x?.tz
  if (typeof e !== 'string' || typeof p !== 'string' || typeof a !== 'string' || typeof tz !== 'string' || e.length > 1500 || tz.length > 60) return null
  try {
    const u = new URL(e); new Intl.DateTimeFormat('en', { timeZone: tz })
    if (u.protocol !== 'https:' || u.port || u.username || !SERVICES.some(r => r.test(u.hostname))) return null
  } catch { return null }
  return un64(p).length === 65 && un64(p)[0] === 4 && un64(a).length === 16 ? { endpoint: e, p256dh: p, auth: a, tz } : null
}

/** One encrypted record. `salt` and `key` are fixed only in the test against the RFC's own example. */
export function encrypt(text: string, d: Pick<Device, 'p256dh' | 'auth'>, salt: Uint8Array = randomBytes(16), key?: Uint8Array): Buffer {
  const me = createECDH('prime256v1'); if (key) me.setPrivateKey(key); else me.generateKeys()
  const mine = me.getPublicKey(), theirs = un64(d.p256dh), hkdf = (ikm: Uint8Array, s: Uint8Array, i: Uint8Array, n: number) => Buffer.from(hkdfSync('sha256', ikm, s, i, n))
  const ikm = hkdf(me.computeSecret(theirs), un64(d.auth), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine]), 32)
  const c = createCipheriv('aes-128-gcm', hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))
  const head = Buffer.alloc(5); head.writeUInt32BE(4096); head[4] = mine.length
  return Buffer.concat([salt, head, mine, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()])
}

let making: Promise<Vapid> = Promise.resolve(null as never)
/** One at a time, so two first visits at once do not make two keys. */
const vapid = (s: Store) => (making = making.then(() => ownKey(s), () => ownKey(s)))
async function ownKey(s: Store): Promise<Vapid> {
  const have = await s.get<Vapid>('vapid'); if (have) return have
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), jwk = privateKey.export({ format: 'jwk' })
  const v = { publicKey: b64(Buffer.concat([Buffer.from([4]), un64(jwk.x!), un64(jwk.y!)])), privateKey: jwk }
  await s.put('vapid', v)
  return v
}
/** Proves to the push service that the message comes from this app. The subject is the app's address, never a person's. */
export function authorization(v: Vapid, endpoint: string, origin?: string, now = Date.now()) {
  const part = (x: object) => b64(Buffer.from(JSON.stringify(x)))
  const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: origin ?? 'https://example.com' })}`
  return `vapid t=${text}.${b64(sign('sha256', Buffer.from(text), { key: createPrivateKey({ key: v.privateKey, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }))}, k=${v.publicKey}`
}

/** Makes the key once, so a page without a server can offer reminders. */
export const prepare = async (s: Store) => { await vapid(s) }
export const info = async (s: Store) => ({ key: (await vapid(s)).publicKey, devices: (await devices(s)).devices.length })
/** Sends to every device, or to one. Devices that no longer exist are forgotten. */
async function send(s: Store, m: Message, fetcher: typeof fetch, only?: string) {
  const p = await devices(s), v = await vapid(s); let sent = 0, failed = 0, gone = 0
  for (const d of p.devices.filter(x => !only || x.endpoint === only)) {
    try {
      const r = await fetcher(d.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { Authorization: authorization(v, d.endpoint, p.origin), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '7200', Urgency: 'high' }, body: new Uint8Array(encrypt(JSON.stringify(m), d)) })
      if (r.ok) sent++
      else if (r.status === 404 || r.status === 410) { gone++; await dropDevice(s, d.endpoint) }
      else { failed++; console.error(`The push service answered ${r.status}.`) }
    } catch { failed++; console.error('The push service could not be reached.') }
  }
  return { sent, failed, gone }
}
export async function test(s: Store, endpoint?: string, fetcher: typeof fetch = fetch) {
  const r = await send(s, { tag: 'test', url: '/#/settings', title: 'Reminders work', body: 'This is how a reminder looks.' }, fetcher, endpoint)
  return { sent: r.sent, failed: r.failed + r.gone }
}

/** Sends what is due now. The large history is read only when something is. */
export async function remind(s: Store, now = new Date(), fetcher: typeof fetch = fetch): Promise<Kind[]> {
  const tz = (await devices(s)).devices.at(-1)?.tz; if (!tz) return []
  const state = await readState(s); if (!state.settings.remind) return []
  const at = clockIn(tz, now), log = (await s.get<Partial<Record<Kind, string>>>('pushsent')) ?? {}, kinds = due(state.settings.remind, at, log), out: Kind[] = []
  if (!kinds.length) return out
  const data = await load(s), c = { acts: data.activities, days: withSleep(data.days, state.sleeps), state, today: at.day, plan: buildPlan(state.settings, state.plan, runsOf(data.activities), at.day) }
  for (const k of kinds) {
    const m = k === 'morning' ? morning(c) : evening(c), r = m && await send(s, m, fetcher)
    if (r && !r.sent && r.failed) continue // tried again a minute later, for two hours
    log[k] = at.day; await s.put('pushsent', log); if (r?.sent) out.push(k)
  }
  return out
}
