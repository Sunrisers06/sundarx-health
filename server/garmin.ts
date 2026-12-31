import { Decoder, Stream as FitStream } from '@garmin/fitsdk'
import { unzipSync } from 'fflate'
import { BEST_M, PACE_FROM, type Activity, type Day, type Form, type Hist, type Stream } from '../shared/types.ts'
import { sportOf } from '../shared/data.ts'
import { addDays, diffDays, range } from '../shared/dates.ts'
import { garminKey } from './config.ts'

const BASE = 'https://personal.connectapi.garmin.com'
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
let token = '', expires = 0, last = 0

export class GarminError extends Error { constructor(message: string, public status = 502) { super(message) } }

async function auth() {
  if (token && Date.now() < expires - 5 * 60_000) return token
  const r = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
    method: 'POST', headers: { Authorization: `ApiKey ${garminKey}`, Accept: '*/*' }, signal: AbortSignal.timeout(30_000),
  })
  if (r.status === 429) throw new GarminError('Garmin is limiting requests. Try again in a few minutes.', 429)
  if (r.status >= 500) throw new GarminError('Garmin Connect is not responding. Try again later.')
  if (!r.ok) throw new GarminError('Garmin did not accept the key. Create a new one in Garmin Connect and replace it.', 401)
  token = (await r.text()).trim()
  try { expires = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).exp * 1000 } catch { expires = Date.now() + 3600_000 }
  return token
}

async function call(path: string, retry = true): Promise<Response> {
  const pause = last + (path.startsWith('/download') ? 900 : 450) - Date.now() // Garmin publishes no rate limit, so stay slow
  if (pause > 0) await wait(pause)
  last = Date.now()
  const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${await auth()}`, Accept: '*/*' }, signal: AbortSignal.timeout(30_000) })
  if (r.status === 401 && retry) { token = ''; return call(path, false) }
  if (r.status === 429) throw new GarminError('Garmin is limiting requests. Try again in a few minutes.', 429)
  return r
}
async function json<T>(path: string): Promise<T | null> {
  const r = await call(path)
  if (r.status === 204 || r.status === 400 || r.status === 404) return null // an empty window comes back as 400
  if (!r.ok) throw new GarminError(`Garmin Connect answered ${r.status}. Try again later.`)
  const t = await r.text()
  return t ? JSON.parse(t) as T : null
}

const round = (n: unknown, p = 0) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : undefined)

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function activities(start: number, limit = 100) {
  const raw = await json<any[]>(`/activitylist-service/activities/search/activities?start=${start}&limit=${limit}`) ?? []
  return {
    count: raw.length, fullName: raw[0]?.ownerFullName as string | undefined,
    items: raw.filter(a => a.activityType?.typeKey !== 'incident_detected').map((a): Activity => ({
      id: a.activityId, name: a.activityName ?? 'Activity', sport: sportOf(a.activityType?.typeKey ?? ''), typeKey: a.activityType?.typeKey ?? '',
      start: a.startTimeLocal, km: round((a.distance ?? 0) / 1000, 3)!, sec: round(a.duration ?? 0)!,
      hr: round(a.averageHR), maxHr: round(a.maxHR), cad: round(a.averageRunningCadenceInStepsPerMinute), elev: round(a.elevationGain),
      kcal: round(a.calories), vo2: a.vO2MaxValue ?? undefined, place: a.locationName ?? undefined,
    })),
  }
}

/** Raise when more is kept of a day, so stored days are read again. */
export const HEALTH_V = 2
const over0 = (n: unknown, p = 0) => { const v = round(n, p); return v != null && v > 0 ? v : undefined } // Garmin writes 0 or -1 where nothing was measured
/** One day of the daily summaries. */
export function dayOf(x: any): Day {
  const m = x.movement, s = x.stress, b = x.bodyBattery, h = x.heartRate, r = x.respiration, o = x.pulseOx, k = x.calories, i = x.intensityMinutes, sec = (ms: unknown) => (s?.avgLevel > 0 && typeof ms === 'number' ? Math.round(ms / 1000) : undefined)
  return {
    d: x.calendarDate, rhr: h?.restingValue || undefined, hrMin: over0(h?.minValue), hrMax: over0(h?.maxValue),
    stress: s?.avgLevel > 0 ? s.avgLevel : undefined, stressMax: over0(s?.maxLevel), calm: sec(s?.restDurationInMillis), low: sec(s?.lowStressDurationInMillis), mid: sec(s?.mediumStressDurationInMillis), high: sec(s?.highStressDurationInMillis),
    bbMax: b?.maxValue ?? undefined, bbMin: b?.minValue ?? undefined, bbUp: b?.chargedValue ?? undefined, bbDown: b?.drainedValue ?? undefined,
    resp: over0(r?.avgValue), respMin: over0(r?.minValue), respMax: over0(r?.maxValue), spo2: over0(o?.avgValue), spo2Min: over0(o?.minValue),
    steps: m?.steps?.value ?? undefined, stepGoal: over0(m?.steps?.goal), walked: round(m?.steps?.distanceInMeters), floors: round(m?.floorsAscended?.value),
    kRest: over0(k?.burnedResting), kAct: round(k?.burnedActive), mod: round(i?.moderate), vig: round(i?.vigorous), imGoal: over0(i?.goal),
  }
}
/** One night. Garmin gives the local clock as if it were UTC. */
export function nightOf(x: any): Day {
  const min = (ms: unknown) => (typeof ms === 'number' ? Math.round((ms - Date.parse(`${x.calendarDate}T00:00:00Z`)) / 60_000) : undefined)
  return {
    d: x.calendarDate, sleep: x.sleepTimeSeconds, deep: x.deepSleepSeconds, light: x.lightSleepSeconds, rem: x.remSleepSeconds, awake: x.awakeSleepSeconds, score: x.sleepScores?.overall?.value,
    nap: over0(x.napTimeSeconds), need: over0((x.sleepNeed?.actual ?? 0) * 60), wakes: x.awakeCount ?? undefined, bed: min(x.sleepStartTimestampLocal), up: min(x.sleepEndTimestampLocal),
    sleepHr: over0(x.avgHeartRate), sleepStress: over0(x.avgSleepStress), sleepResp: over0(x.averageRespirationValue), sleepSpo2: over0(x.averageSpO2Value),
  }
}

/** Health of up to 100 days. Sleep and HRV come in pieces of four weeks, because Garmin refuses longer ones. */
export async function dayWindow(from: string, to: string): Promise<Day[]> {
  const out = new Map<string, Day>()
  const set = (v: Day) => { let x = out.get(v.d); if (!x) out.set(v.d, (x = { d: v.d })); for (const [k, n] of Object.entries(v)) if (n != null) (x as any)[k] = n }
  const sum = await json<{ data?: any[] }>(`/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`)
  for (const x of sum?.data ?? []) set(dayOf(x))
  const vo = await json<any[]>(`/metrics-service/metrics/maxmet/daily/${from}/${to}`)
  for (const { generic: x } of vo ?? []) if (x?.vo2MaxValue > 0) set({ d: x.calendarDate, vo2: round(x.vo2MaxPreciseValue ?? x.vo2MaxValue, 1) })
  if (!sum?.data?.length) return [...out.values()] // the watch was not worn
  for (let a = from; a <= to; a = addDays(a, 28)) {
    const b = addDays(a, 27) < to ? addDays(a, 27) : to
    const sleep = await json<any[]>(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${a}&endDate=${b}`)
    for (const x of sleep ?? []) if (x.sleepTimeSeconds > 0) set(nightOf(x))
    const hrv = await json<{ hrvSummaries?: any[] }>(`/hrv-service/hrv/daily/${a}/${b}`)
    for (const x of hrv?.hrvSummaries ?? []) if (x.lastNightAvg > 0) set({ d: x.calendarDate, hrv: x.lastNightAvg, hrvHigh: over0(x.lastNight5MinHigh) })
  }
  // Fitness age is one question a day and moves slowly, so every 14th day is enough. It starts at some day: before it there is none.
  for (const d of range(from, to).filter(d => diffDays('2020-01-01', d) % 14 === 0).reverse()) { const x = await ages(d); if (!x.fitAge) { if (d === to) continue; break } set({ d, fitAge: x.fitAge, fitBest: x.fitBest }) }
  return [...out.values()]
}
export async function weights(from: string, to: string) {
  const w = await json<{ dailyWeightSummaries?: any[] }>(`/weight-service/weight/range/${from}/${to}?includeAll=true`)
  return (w?.dailyWeightSummaries ?? []).map(x => ({ d: x.summaryDate as string, kg: round((x.latestWeight?.weight ?? x.maxWeight) / 1000, 1)! })).filter(x => x.kg > 0)
}
export async function ages(d: string) {
  const x = await json<{ chronologicalAge?: number; fitnessAge?: number; achievableFitnessAge?: number }>(`/fitnessage-service/fitnessage/v2/${d}`)
  return { age: x?.chronologicalAge, fitAge: over0(x?.fitnessAge, 1), fitBest: over0(x?.achievableFitnessAge, 1) }
}

/** Raise when the histogram rules change, so stored runs are read again. */
export const HIST_V = 2
export const WARMUP = 360, STEP = 5
/** Pace counts running only. Walking breaks have a cadence under 130 steps a minute. */
const isRunning = (r: { cadence?: number; enhancedSpeed?: number }) => (r.cadence ? r.cadence >= 65 && (r.enhancedSpeed ?? 0) > 1 : (r.enhancedSpeed ?? 0) > 1.6)
/** The track as a drawing only: moved to zero, scaled to a fixed box, about 300 points. Where it was run cannot be read back. */
export function outline(records: { positionLat?: number; positionLong?: number }[]): number[] | null {
  const deg = 180 / 2 ** 31, ps = records.filter(r => r.positionLat != null && r.positionLong != null).map(r => [r.positionLong! * deg, r.positionLat! * deg])
  if (ps.length < 20) return null
  const k = Math.cos((ps[0][1] * Math.PI) / 180), xs = ps.map(p => p[0] * k), ys = ps.map(p => -p[1])
  const min = (v: number[]) => v.reduce((a, b) => Math.min(a, b)), max = (v: number[]) => v.reduce((a, b) => Math.max(a, b))
  const x0 = min(xs), y0 = min(ys), size = Math.max(max(xs) - x0, max(ys) - y0)
  if (size < 0.0003) return null // under about 30 metres: standing still or indoors
  const step = Math.max(1, Math.ceil(ps.length / 300)), out: number[] = []
  for (let i = 0; i < ps.length; i += step) out.push(Math.round(((xs[i] - x0) / size) * 1000), Math.round(((ys[i] - y0) / size) * 1000))
  return out
}
export interface Rec {
  timestamp: Date; heartRate?: number; distance?: number; enhancedSpeed?: number; enhancedAltitude?: number; cadence?: number; fractionalCadence?: number; positionLat?: number; positionLong?: number
  power?: number; stanceTime?: number; verticalOscillation?: number; verticalRatio?: number; stepLength?: number; stanceTimeBalance?: number; temperature?: number
}
/** Fastest stretch of each set distance, by the clock, pauses included. Distance gained faster than 7 m/s is a GPS jump and does not count. */
export function bestsOf(records: Rec[]): Record<string, number> {
  const T: number[] = [], D: number[] = []
  let last: number | null = null, sum = 0
  for (const r of records) {
    if (r.distance == null) continue
    const t = r.timestamp.getTime() / 1000, dt = T.length ? t - T.at(-1)! : 0, dm = last == null ? 0 : r.distance - last
    if (T.length && dt <= 0) continue
    if (dm > 0 && dm <= 7 * dt) sum += dm
    last = r.distance; T.push(t); D.push(sum)
  }
  const out: Record<string, number> = {}
  for (const m of BEST_M) {
    let best = Infinity
    for (let i = 0, j = 0; i < T.length; i++) {
      if (D[i] < m) continue
      while (D[j + 1] <= D[i] - m) j++
      const gap = D[j + 1] - D[j], start = T[j] + (gap > 0 ? ((D[i] - m - D[j]) / gap) * (T[j + 1] - T[j]) : 0)
      best = Math.min(best, T[i] - start)
    }
    if (best < Infinity) out[m] = Math.round(best)
  }
  return out
}
/** Running form over the parts that were run, not walked. A watch that does not measure something leaves it out. */
export function formOf(records: Rec[]): Form {
  const sums = new Map<keyof Form, [number, number]>(), add = (k: keyof Form, v: number | undefined, ok = true) => { if (v == null || !Number.isFinite(v) || !ok) return; const s = sums.get(k) ?? [0, 0]; s[0] += v; s[1]++; sums.set(k, s) }
  for (const r of records) {
    add('temp', r.temperature)
    if (!isRunning(r)) continue
    const steps = ((r.cadence ?? 0) + (r.fractionalCadence ?? 0)) * 2
    add('power', r.power, r.power! > 0); add('contact', r.stanceTime, r.stanceTime! > 0); add('bounce', r.verticalOscillation! / 10, r.verticalOscillation! > 0); add('ratio', r.verticalRatio, r.verticalRatio! > 0); add('balance', r.stanceTimeBalance, r.stanceTimeBalance! > 0)
    add('stride', r.stepLength ? r.stepLength / 1000 : steps ? (r.enhancedSpeed! * 60) / steps : undefined)
  }
  const places: Record<keyof Form, number> = { power: 0, contact: 0, bounce: 1, ratio: 1, stride: 2, balance: 1, temp: 0 }
  // Under two minutes of readings says nothing about form.
  return Object.fromEntries([...sums].filter(([, [, n]]) => n >= Math.min(120, records.length * 0.2)).map(([k, [v, n]]) => [k, round(v / n, places[k])!]))
}
const paceZone = (v: number) => { const p = v > 0.3 ? 1000 / v : Infinity; let z = 0; while (z + 1 < PACE_FROM.length && p <= PACE_FROM[z + 1]) z++; return z }

/** Everything the app keeps of one file: a heart-rate histogram, best stretches, pace zones, form, and a light 5-second trace. */
export interface Digest { hist: Hist | null; stream: Stream; bests: Record<string, number>; paces: number[]; form?: Form }
export function digest(records: Rec[]): Digest {
  const F = 40, N = 190
  const s = Array(N).fill(0), w = Array(N).fill(0), m = Array(N).fill(0)
  const st: Stream = { t: [], hr: [], v: [], dist: [], alt: [], shape: outline(records) }
  const t0 = records[0]?.timestamp.getTime() ?? 0
  const paces: number[] = Array(PACE_FROM.length).fill(0)
  let active = 0, nextAt = 0
  records.forEach((r, i) => {
    const nxt = records[i + 1]
    // A gap longer than 15 seconds is a pause, not running time.
    const dt = nxt ? (nxt.timestamp.getTime() - r.timestamp.getTime()) / 1000 : 1
    const sec = dt > 15 ? 1 : Math.max(0, dt)
    const dm = nxt?.distance != null && r.distance != null && dt <= 15 ? Math.max(0, nxt.distance - r.distance) : 0
    if (r.heartRate && r.heartRate >= F && r.heartRate < F + N) {
      const k = r.heartRate - F
      s[k] += sec
      if (active >= WARMUP && isRunning(r)) { w[k] += sec; m[k] += dm }
    }
    if (r.enhancedSpeed != null) paces[paceZone(r.enhancedSpeed)] += sec
    const t = (r.timestamp.getTime() - t0) / 1000
    if (t >= nextAt) {
      st.t.push(Math.round(t)); st.hr.push(r.heartRate ?? null); st.v.push(round(r.enhancedSpeed ?? 0, 2)!)
      st.dist.push(Math.round(r.distance ?? st.dist.at(-1) ?? 0)); st.alt.push(round(r.enhancedAltitude, 1) ?? null)
      nextAt = t + STEP
    }
    active += sec
  })
  const lo = s.findIndex(x => x > 0), hi = s.findLastIndex(x => x > 0)
  const form = formOf(records), more = { stream: st, bests: bestsOf(records), paces: paces.map(Math.round), ...(Object.keys(form).length ? { form } : {}) }
  if (lo < 0) return { hist: null, ...more }
  const cut = (x: number[]) => x.slice(lo, hi + 1).map(v => Math.round(v))
  return { hist: { v: HIST_V, f: F + lo, s: cut(s), w: cut(w), m: cut(m) }, ...more }
}
/** The zip Garmin keeps for one activity. Null for manual entries. */
export async function raw(id: number) {
  const r = await call(`/download-service/files/activity/${id}`)
  if (r.status === 404 || r.status === 400) return null
  if (!r.ok) throw new GarminError(`Garmin Connect answered ${r.status} for a run file.`)
  return new Uint8Array(await r.arrayBuffer())
}
export async function fit(id: number) {
  const zip = await raw(id)
  if (!zip) return digest([])
  const files = unzipSync(zip)
  const name = Object.keys(files).find(n => /\.fit$/i.test(n))
  if (!name) return digest([])
  const { messages } = new Decoder(FitStream.fromBuffer(Buffer.from(files[name]))).read() as { messages: any }
  return digest((messages.recordMesgs ?? []).filter((x: any) => x.timestamp instanceof Date))
}
