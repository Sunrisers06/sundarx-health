import { unzipSync } from 'fflate'
import type { Day } from '../shared/types.ts'

/* Training readiness, training load, race times and lactate threshold. Garmin does not give them to a personal key,
   only in the export of all your data. This reads them from that zip and looks at nothing else in it. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const KINDS = { ready: /TrainingReadinessDTO_[^/]*\.json$/, load: /MetricsAcuteTrainingLoad_[^/]*\.json$/, race: /RunRacePredictions_[^/]*\.json$/, body: /_userBioMetrics\.json$/ }
export type Backup = Record<keyof typeof KINDS, any[]>
export function openBackup(zip: Uint8Array): Backup {
  const files = unzipSync(zip, { filter: f => Object.values(KINDS).some(k => k.test(f.name)) }), text = new TextDecoder()
  return Object.fromEntries(Object.entries(KINDS).map(([k, name]) => [k, Object.keys(files).filter(f => name.test(f)).flatMap(f => { const x = JSON.parse(text.decode(files[f])); return Array.isArray(x) ? x : [] })])) as Backup
}

const dayOf = (v: unknown) => (typeof v === 'number' ? new Date(v).toISOString() : String(v)).slice(0, 10), good = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
const byDay = (xs: any[], d: (x: any) => unknown = x => x.calendarDate, at: (x: any) => unknown = x => x.timestamp) => Map.groupBy([...xs].sort((a, b) => (String(at(a)) < String(at(b)) ? -1 : 1)), x => dayOf(d(x)))
/** One entry per day. Readiness is the one you wake up with; the others are the last of the day. */
export function backupDays(b: Backup): Day[] {
  const out = new Map<string, Day>(), set = (d: string, v: Partial<Day>) => out.set(d, { ...(out.get(d) ?? { d }), ...v })
  for (const [d, xs] of byDay(b.ready)) {
    const ok = xs.filter(x => good(x.score)), woke = ok.filter(x => x.inputContext === 'AFTER_WAKEUP_RESET'), x = woke.find(v => v.validSleep) ?? woke[0] ?? ok[0]
    if (x) set(d, { ready: x.score })
  }
  for (const [d, xs] of byDay(b.load)) { const x = xs.at(-1); if (x.dailyTrainingLoadAcute >= 0) set(d, { load: x.dailyTrainingLoadAcute, ...(good(x.dailyTrainingLoadChronic) ? { loadLong: x.dailyTrainingLoadChronic } : {}) }) }
  for (const [d, xs] of byDay(b.race)) { const x = xs.at(-1); if (good(x.raceTime5K)) set(d, { p5: x.raceTime5K, p10: x.raceTime10K, p21: x.raceTimeHalf, p42: x.raceTimeMarathon }) }
  // The threshold speed is stored as a tenth of metres a second.
  for (const [d, xs] of byDay(b.body.filter(x => x.metaData?.calendarDate), x => x.metaData.calendarDate, x => x.metaData.calendarDate)) for (const x of xs) {
    if (good(x.lactateThresholdHearRate)) set(d, { ltHr: x.lactateThresholdHearRate })
    if (good(x.lactateThresholdSpeed)) set(d, { ltPace: Math.round(100 / x.lactateThresholdSpeed) })
  }
  return [...out.values()].sort((a, b) => a.d.localeCompare(b.d))
}
