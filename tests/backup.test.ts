import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { backupDays, openBackup, type Backup } from '../server/backup.ts'
import { bodyOf, bodyRows } from '../shared/body.ts'

const none: Backup = { ready: [], load: [], race: [], body: [] }
describe('Garmin export', () => {
  it('opens only the four kinds of files, whatever folder they are in', () => {
    const j = (x: unknown) => strToU8(JSON.stringify(x)), zip = zipSync({ 'A/B/TrainingReadinessDTO_1_2_3.json': j([{ a: 1 }]), 'A/B/TrainingReadinessDTO_2_3_3.json': j([{ a: 2 }]), 'A/9_userBioMetrics.json': j([{ b: 1 }]), 'customer_data/customer.json': strToU8('not json'), 'A/9_userBioMetricProfileData.json': strToU8('not json') })
    expect(openBackup(zip)).toEqual({ ready: [{ a: 1 }, { a: 2 }], load: [], race: [], body: [{ b: 1 }] })
  })
  it('takes the readiness you wake up with, not the one after a run or a nap', () => {
    const x = (timestamp: string, inputContext: string, score?: number, validSleep = true, calendarDate = '2030-05-02') => ({ calendarDate, timestamp, inputContext, score, validSleep })
    expect(backupDays({ ...none, ready: [x('2030-05-02T03:00:00.0', 'AFTER_POST_EXERCISE_RESET', 30), x('2030-05-01T20:00:00.0', 'UPDATE_REALTIME_VARIABLES', 88, false), x('2030-05-02T09:00:00.0', 'AFTER_WAKEUP_RESET', 50), x('2030-05-02T01:00:00.0', 'AFTER_WAKEUP_RESET', 70)] })).toEqual([{ d: '2030-05-02', ready: 70 }])
    expect(backupDays({ ...none, ready: [x('2030-01-08T07:00:00.0', 'AFTER_WAKEUP_RESET', undefined, false, '2030-01-08')] })).toEqual([])
  })
  it('takes the last load and race times of a day, and reads the threshold as a pace', () => {
    const day = Date.UTC(2030, 4, 2), load = (timestamp: number, a: number) => ({ calendarDate: day, timestamp, dailyTrainingLoadAcute: a, dailyTrainingLoadChronic: 200 }), race = (timestamp: string, s: number) => ({ calendarDate: '2030-05-02', timestamp, raceTime5K: s, raceTime10K: 3100, raceTimeHalf: 7000, raceTimeMarathon: 15000 })
    const [d] = backupDays({ ...none, load: [load(day + 9e6, 300), load(day + 6e6, 250)], race: [race('2030-05-02T03:00', 1500), race('2030-05-01T18:00', 1490)], body: [{ metaData: { calendarDate: '2030-05-02T08:00:00.0' }, lactateThresholdSpeed: 0.25, lactateThresholdHearRate: 160 }, { metaData: { calendarDate: '2030-05-02T09:00:00' }, height: 170 }] })
    expect(d).toEqual({ d: '2030-05-02', load: 300, loadLong: 200, p5: 1500, p10: 3100, p21: 7000, p42: 15000, ltHr: 160, ltPace: 400 })
    expect(bodyOf('ratio').get(d)).toBe(1.5); expect(bodyRows([d], ['ltPace', 'ready'], 'month', '2030-05-01', '2030-05-02')[0].v).toEqual({ ltPace: 400, ready: null })
  })
})
