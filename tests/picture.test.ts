import { describe, expect, it } from 'vitest'
import { canBack } from '../src/backdrops.ts'
import { backOf, caption, FORMATS, frameOf, hit, isHeic, lead, nameOf, newLook, readLook, SIZE, spotOf, statsOf, stylesFor, tileOf } from '../src/picture.ts'
import { rowsOf, splitsOf } from '../src/art.ts'
import type { Activity, Stream } from '../shared/types.ts'

const act = (x: Partial<Activity>): Activity => ({ id: 1, name: 'x', sport: 'run', typeKey: 'running', start: '2027-01-01 07:00:00', km: 11.4, sec: 4590, hr: 134, elev: 9, ...x })
const on = newLook().stats
describe('day picture', () => {
  it('knows a HEIC photo by its first bytes', async () => {
    const file = (brand: string) => new Blob([new Uint8Array([0, 0, 0, 24]), `ftyp${brand}`, new Uint8Array(12)])
    for (const b of ['heic', 'heix', 'mif1']) expect(await isHeic(file(b))).toBe(true)
    expect(await isHeic(file('avif'))).toBe(false); expect(await isHeic(new Blob([new Uint8Array([255, 216, 255, 224])]))).toBe(false); expect(await isHeic(new Blob([]))).toBe(false)
  })
  it('shows the numbers of the run', () => expect(statsOf(act({}), on, 143)).toEqual([['Distance', '11.40 km'], ['Time', '1:16:30'], ['Pace', '6:43/km'], ['Elev. gain', '9 m'], ['Avg HR', '134 bpm']]))
  it('uses speed for rides and calories for things without distance', () => {
    expect(statsOf(act({ sport: 'ride', km: 20.87, sec: 3613 }), on, 143)[2]).toEqual(['Speed', '20.8 km/h'])
    expect(statsOf(act({ sport: 'gym', km: 0, sec: 1800, kcal: 120, hr: undefined }), on, 143)).toEqual([['Time', '30:00'], ['Calories', '120']])
  })
  it('shows only the chosen numbers', () => expect(statsOf(act({}), ['hr', 'distance'], 143).map(x => x[0])).toEqual(['Distance', 'Avg HR']))
  it('is about the run, even when something else took longer', () => expect(lead([act({ id: 2, sport: 'other', sec: 9000 }), act({})])?.id).toBe(1))
  it('offers only styles that have something to show', () => {
    const t: Stream = { t: [], hr: [], v: [], shape: [0, 0, 1000, 1000] } as unknown as Stream
    expect(stylesFor({ acts: [], tracks: new Map(), day: undefined, ceil: 143 })).toEqual([])
    expect(stylesFor({ acts: [], tracks: new Map(), day: { d: '2027-01-01', steps: 5000 }, ceil: 143 })).toEqual(['day'])
    const few = stylesFor({ acts: [act({})], tracks: new Map(), day: undefined, ceil: 143 }); for (const k of ['route', 'heart', 'ring', 'splits', 'day'] as const) expect(few).not.toContain(k); expect(few).toContain('receipt')
    expect(stylesFor({ acts: [act({})], tracks: new Map([[1, t]]), day: undefined, ceil: 143 })).toContain('route')
  })
  it('leaves out health numbers that were not recorded', () => { expect(tileOf({ d: '2027-01-01', steps: 5000 }, 'steps')).toEqual(['Steps', '5,000']); expect(tileOf({ d: '2027-01-01' }, 'sleep')).toBeNull() })
  it('uses the name from Garmin until you write a title', () => { const s = { acts: [act({ name: 'Riverside - MAF Running' })], day: undefined, date: '1 January 2027', ceil: 143 }; expect(caption(s, newLook(), 'cards')).toMatch(/^Riverside - MAF Running: /); expect(nameOf(act({ name: ' ' }))).toBe('Running') })
  it('times each full kilometre and leaves out pauses', () => {
    const t = [0, 100, 200, 300, 900, 1000, 1100, 1200], d = [0, 250, 500, 750, 752, 1000, 1500, 1900]
    const [one, ...rest] = splitsOf({ t, dist: d }); expect(one).toBeCloseTo(400); expect(rest).toEqual([])
    expect(rowsOf(Array(21).fill(360)).map(x => x.label)).toEqual(['1 to 5', '6 to 10', '11 to 15', '16 to 20'])
  })
  it('refuses broken mix and effect values', () => { const l = readLook({ mix: 7, fx: 'lava', blend: 1, artSize: 'x', artAt: { x: null } }); expect([l.mix, l.fx, l.blend, l.artSize, l.artAt]).toEqual([0, 'none', 'fade', 1, { x: 0, y: 0 }]) })
  it('writes a caption', () => expect(caption({ acts: [act({})], day: undefined, date: '1 January 2027', ceil: 143 }, { ...newLook(), title: 'New year run' }, 'cards')).toBe('New year run: 11.40 km, 1:16:30, pace 6:43/km, elev. gain 9 m, avg HR 134 bpm\n1 January 2027'))
  it('reads a look kept by an older version', () => { const l = readLook({ format: 'square', scene: 'dawn', zoom: 2 }); expect(l.format).toBe('post'); expect(l.zoom).toBe(2); expect(l.stats).toEqual(on) })
  it('keeps an older on or off tag, and refuses a broken colour', () => { expect(readLook({ tag: false }).tag).toBe('none'); expect(readLook({ tag: true }).tag).toBe('garmin'); expect(readLook({ colors: ['red', '#112233'] }).colors).toEqual([newLook().colors[0], '#112233']) })
  it('falls back when a day has no route or heart rate for the background', () => {
    const s = (shape: number[] | null, n: number) => ({ acts: [act({})], look: { ...newLook(), back: 'route' as const }, tracks: new Map([[1, { shape, hr: Array(n).fill(140) } as unknown as Stream]]) })
    expect(backOf(s(null, 0))).toBe('dawn'); expect(backOf(s([0, 0, 9, 9], 0))).toBe('route'); expect(canBack('ridge', { hr: Array(20).fill(140), colors: ['', ''] })).toBe(false)
  })
  it('photo always covers the picture', () => {
    for (const p of [{ width: 4000, height: 3000 }, { width: 900, height: 1600 }]) for (const [format] of FORMATS) for (const pan of [{ x: 0, y: 0 }, { x: 9999, y: -9999 }]) {
      const b = frameOf(p, { ...newLook(), format, pan, zoom: 1.4 }), [w, h] = SIZE[format]; expect(b.x).toBeLessThanOrEqual(0.01); expect(b.y).toBeLessThanOrEqual(0.01); expect(b.x + b.w).toBeGreaterThanOrEqual(w - 0.01); expect(b.y + b.h).toBeGreaterThanOrEqual(h - 0.01)
    }
  })
  it('finds the card under the pointer', () => { const l = newLook(), c = spotOf(l, 7, 1); expect(hit(l, [5, 7], c)).toBe(1); expect(hit(l, [5, 7], { x: 1070, y: 1070 })).toBe(-1) })
})
