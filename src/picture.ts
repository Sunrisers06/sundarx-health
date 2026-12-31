import type { Activity, Day, Sport, Stream } from '../shared/types.ts'
import { split } from '../shared/maf.ts'
import { hm } from '../shared/recovery.ts'
import { clock, int, pace } from './format.ts'
import { artOk, isArt, pieceOf, type Art } from './art.ts'
import { BACKS, canBack, paintBack, type Back, type Own } from './backdrops.ts'
import { EFFECTS, paintFx, type Fx } from './effects.ts'
import { fit, font, icon, line, slope, trace, type G } from './pen.ts'

/** Draws the day picture in the browser: a background, a style, and the numbers you chose. */
export type Format = 'post' | 'portrait' | 'story' | 'wide'
export type Style = 'cards' | 'clean' | 'route' | 'heart' | 'poster' | 'cutout' | 'day' | 'watch' | 'bib' | 'print' | 'cover' | Art
export type Blend = 'fade' | 'light' | 'rich' | 'dark' | 'below' | 'edges'
export type Tag = 'garmin' | 'own' | 'maf' | 'none'
export type Paint = 'bold' | 'classic' | 'glass' | 'white'
export type Filter = 'none' | 'warm' | 'cool' | 'mono' | 'vivid'
export type Stat = 'distance' | 'time' | 'pace' | 'elev' | 'hr' | 'kcal' | 'cad' | 'band'
export type Tile = 'steps' | 'sleep' | 'battery' | 'rhr' | 'hrv' | 'stress'
export const SIZE: Record<Format, [number, number]> = { post: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920], wide: [1920, 1080] }
export const FORMATS: [Format, string][] = [['post', 'Square'], ['portrait', 'Portrait'], ['story', 'Story'], ['wide', 'Wide']]
export const STYLE_GROUPS: [string, [Style, string][]][] = [
  ['Simple', [['cards', 'Cards'], ['clean', 'Clean'], ['bar', 'Slim bar'], ['poster', 'Big number'], ['cutout', 'Cut-out'], ['day', 'My day']]],
  ['From your activity', [['route', 'Route'], ['heart', 'Heart rate'], ['ring', 'MAF ring'], ['splits', 'Pace bars']]],
  ['Creative', [['watch', 'Watch'], ['bib', 'Race bib'], ['medal', 'Medal'], ['ticket', 'Ticket'], ['print', 'Instant photo'], ['stamp', 'Stamp'], ['cover', 'Magazine'], ['news', 'Newspaper'], ['receipt', 'Receipt'], ['comic', 'Comic'], ['board', 'Scoreboard'], ['neon', 'Neon sign'], ['dogtag', 'Dog tag']]],
]
export const STYLES: [Style, string][] = STYLE_GROUPS.flatMap(x => x[1])
export const BLENDS: [Blend, string][] = [['fade', 'Fade'], ['light', 'Light'], ['rich', 'Rich'], ['dark', 'Dark'], ['below', 'From below'], ['edges', 'Around edges']]
/** Your own tag, until you write another one. */
export const OWN_TAG = 'SundarX'
export const TAGS: [Tag, string][] = [['garmin', 'Garmin'], ['own', OWN_TAG], ['maf', 'SundarX Health'], ['none', 'None']]
export const PAINTS: [Paint, string][] = [['bold', 'Bold'], ['classic', 'Classic'], ['glass', 'Glass'], ['white', 'White']]
export const FILTERS: [Filter, string][] = [['none', 'Original'], ['warm', 'Warm'], ['cool', 'Cool'], ['mono', 'Black and white'], ['vivid', 'Vivid']]
export const STATS: [Stat, string][] = [['distance', 'Distance'], ['time', 'Time'], ['pace', 'Pace'], ['elev', 'Elev. gain'], ['hr', 'Avg HR'], ['kcal', 'Calories'], ['cad', 'Cadence'], ['band', 'In band']]
export const TILES: [Tile, string][] = [['steps', 'Steps'], ['sleep', 'Sleep'], ['battery', 'Body Battery'], ['rhr', 'Resting HR'], ['hrv', 'HRV'], ['stress', 'Stress']]
export const CARD = { w: 500, h: 226 }
export interface Spot { x: number; y: number }
export interface Look { style: Style; format: Format; back: Back; filter: Filter; stats: Stat[]; tiles: Tile[]; title: string; route: boolean; date: boolean; tag: Tag; tagText: string; paint: Paint; colors: [string, string]; mix: number; blend: Blend; fx: Fx; fxMix: number; artAt: Spot; artSize: number; artSee: number; zoom: number; pan: Spot; spots: Record<number, Spot> }
export const newLook = (): Look => ({ style: 'cards', format: 'post', back: 'dawn', filter: 'none', stats: ['distance', 'time', 'pace', 'elev', 'hr'], tiles: ['steps', 'sleep', 'battery', 'rhr'], title: '', route: true, date: true, tag: 'garmin', tagText: OWN_TAG, paint: 'bold', colors: ['#2fb5a5', '#3454c8'], mix: 0, blend: 'fade', fx: 'none', fxMix: 0.6, artAt: { x: 0, y: 0 }, artSize: 1, artSee: 1, zoom: 1, pan: { x: 0, y: 0 }, spots: {} })
export type Icons = Record<string, string[]>
export interface Scene { acts: Activity[]; tracks: Map<number, Stream | null>; day?: Day; photo: ImageBitmap | null; look: Look; icons: Icons; date: string; ceil: number }

export const HUE: Record<Sport, [string, string, string]> = { // light, deep, route line
  run: ['#ef6a5e', '#c5403f', '#8f2529'], ride: ['#4fa83c', '#2f7f2c', '#1c5a1f'], walk: ['#2f8fe0', '#1a66b5', '#0f4683'], gym: ['#b9820f', '#8f600a', '#5f3f05'], football: ['#1ba39c', '#0d746f', '#074a47'], other: ['#b357c4', '#843596', '#5a2169'],
}
const SPORT_NAME: Record<Sport, string> = { run: 'Running', ride: 'Cycling', walk: 'Walking', gym: 'Workout', football: 'Football', other: 'Activity' }
const TYPE_NAME: Record<string, string> = { yoga: 'Yoga', hiit: 'HIIT', soccer: 'Football', meditation: 'Meditation', indoor_cardio: 'Cardio', strength_training: 'Strength', hiking: 'Hiking' }
export const titleOf = (a: Activity) => TYPE_NAME[a.typeKey] ?? SPORT_NAME[a.sport]
/** The name the activity has in Garmin. */
export const nameOf = (a: Activity) => a.name.trim() || titleOf(a)
/** What the picture is about: the longest run, or else the longest anything. */
export const byWeight = (a: Activity, b: Activity) => Number(b.sport === 'run') - Number(a.sport === 'run') || b.sec - a.sec
export const lead = (acts: Activity[]): Activity | undefined => [...acts].sort(byWeight)[0]

/** Pace says something about these; not about football or yoga. */
export const PACED = new Set<Sport>(['run', 'walk', 'ride'])
export const hasWay = (a: Activity) => a.km >= 0.1
export const dist = (a: Activity) => (Math.floor(a.km * 100 + 1e-6) / 100).toFixed(2)
/** One number of an activity with its label, or null when it was not recorded. */
export function statOf(a: Activity, k: Stat, ceil: number): [string, string] | null {
  const way = hasWay(a) && a.sec > 0
  switch (k) {
    case 'distance': return way ? ['Distance', `${dist(a)} km`] : null
    case 'time': return ['Time', clock(a.sec)]
    case 'pace': return !way || !PACED.has(a.sport) ? null : a.sport === 'ride' ? ['Speed', `${(a.km / (a.sec / 3600)).toFixed(1)} km/h`] : ['Pace', `${pace(a.sec / a.km)}/km`]
    case 'elev': return way && a.elev != null ? ['Elev. gain', `${int(a.elev)} m`] : null
    case 'hr': return a.hr ? ['Avg HR', `${a.hr} bpm`] : null
    case 'kcal': return a.kcal ? ['Calories', int(a.kcal)] : null
    case 'cad': return a.sport === 'run' && a.cad ? ['Cadence', `${a.cad} spm`] : null
    case 'band': { const p = a.sport === 'run' ? split(a, ceil) : null; return p ? ['In band', `${Math.round(p.band / 60)} min`] : null }
  }
}
/** Chosen numbers, always in the same order. Without a distance, calories step in. */
export function statsOf(a: Activity, on: Stat[], ceil: number) {
  const keys = hasWay(a) || on.includes('kcal') ? on : [...on, 'kcal' as const]
  return STATS.filter(([k]) => keys.includes(k)).map(([k]) => statOf(a, k, ceil)).filter((x): x is [string, string] => !!x)
}
export function tileOf(d: Day | undefined, k: Tile): [string, string] | null {
  if (!d) return null
  const v: Record<Tile, string | null> = { steps: d.steps ? int(d.steps) : null, sleep: d.sleep ? hm(d.sleep) : null, battery: d.bbMax != null ? String(d.bbMax) : null, rhr: d.rhr ? `${d.rhr} bpm` : null, hrv: d.hrv ? `${Math.round(d.hrv)} ms` : null, stress: d.stress ? String(d.stress) : null }
  return v[k] ? [TILES.find(t => t[0] === k)![1], v[k]] : null
}
/** The same facts as words, for a caption. */
export function caption(s: Pick<Scene, 'acts' | 'day' | 'date' | 'ceil'>, look: Look, style: Style) {
  if (style === 'day') return `My day, ${s.date}: ${look.tiles.map(k => tileOf(s.day, k)).filter(x => !!x).map(([a, b]) => `${a} ${b}`).join(', ')}.`
  return `${s.acts.map(a => `${look.title.trim() && a === lead(s.acts) ? look.title.trim() : nameOf(a)}: ${statsOf(a, look.stats, s.ceil).map(([k, v]) => (k === 'Distance' || k === 'Time' ? v : `${k.toLowerCase().replace('hr', 'HR')} ${v}`)).join(', ')}`).join('\n')}\n${s.date}`
}
/** Styles that have something to show for this day. */
export function stylesFor(s: Pick<Scene, 'acts' | 'tracks' | 'day' | 'ceil'>): Style[] {
  const m = lead(s.acts), t = m && s.tracks.get(m.id), out: Style[] = []
  const beats = !!t && t.hr.filter(x => x != null).length > 20
  for (const [k] of STYLES) if (k === 'day' ? TILES.some(([x]) => tileOf(s.day, x)) : m && (k === 'route' ? !!t?.shape : k === 'heart' ? beats : !isArt(k) || artOk(k, s, m))) out.push(k)
  return out
}

/* ---- layout ---- */
const TILT = [-7, -6, 5, -4]
/** Card centres when nothing was moved. The first two sit where a selfie usually leaves room. */
export function spotOf(look: Look, id: number, i: number): Spot {
  const [w, h] = SIZE[look.format], tall = look.format === 'story', at: Spot[] = look.format === 'wide'
    ? [{ x: 0.19 * w, y: 0.2 * h }, { x: 0.17 * w, y: 0.5 * h }, { x: 0.76 * w, y: 0.25 * h }, { x: 0.78 * w, y: 0.53 * h }]
    : [{ x: 500, y: 0.17 * h + 10 }, { x: 290, y: (tall ? 0.36 : 0.6) * h }, { x: 770, y: (tall ? 0.52 : 0.4) * h }, { x: 300, y: (tall ? 0.66 : 0.38) * h }]
  return look.spots[id] ?? at[i % 4]
}
/** The card under a point, topmost first. */
export function hit(look: Look, ids: number[], p: Spot) {
  for (let i = ids.length - 1; i >= 0; i--) {
    const c = spotOf(look, ids[i], i), a = (-TILT[i % 4] * Math.PI) / 180, dx = (p.x - c.x) / look.artSize, dy = (p.y - c.y) / look.artSize
    if (Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < CARD.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < CARD.h / 2) return i
  }
  return -1
}
/** Where the photo lies: it always covers the whole picture. */
export function frameOf(p: { width: number; height: number }, look: Look) {
  const [W, H] = SIZE[look.format], k = Math.max(W / p.width, H / p.height) * look.zoom, w = p.width * k, h = p.height * k
  const keep = (v: number, room: number) => Math.min(room / 2, Math.max(-room / 2, v))
  return { x: (W - w) / 2 + keep(look.pan.x, w - W), y: (H - h) / 2 + keep(look.pan.y, h - H), w, h }
}

/* ---- drawing ---- */
/** What the backgrounds drawn from your run need. */
export function ownOf(s: Pick<Scene, 'acts' | 'tracks' | 'look'>): Own { const m = lead(s.acts), t = m && s.tracks.get(m.id); return { shape: t?.shape, hr: t?.hr.filter((x): x is number => x != null), colors: s.look.colors } }
/** The chosen background, or dawn when this day has no route or heart rate for it. */
export const backOf = (s: Pick<Scene, 'acts' | 'tracks' | 'look'>): Back => (canBack(s.look.back, ownOf(s)) ? s.look.back : 'dawn')
/** Colour changes are painted on top, so they work in every browser. */
function tint(g: G, w: number, h: number, f: Filter, again: () => void) {
  const lay = (mode: GlobalCompositeOperation, color: string) => { g.globalCompositeOperation = mode; g.fillStyle = color; g.fillRect(0, 0, w, h) }
  g.save()
  if (f === 'mono') lay('saturation', '#808080')
  if (f === 'warm') { lay('soft-light', 'rgb(255 150 60 / .55)'); lay('multiply', 'rgb(255 236 214 / .6)') }
  if (f === 'cool') { lay('soft-light', 'rgb(50 120 255 / .5)'); lay('multiply', 'rgb(222 236 255 / .6)') }
  if (f === 'vivid') { g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.45; again() }
  g.restore()
}
const CLASSIC: Record<Sport, [string, string, string]> = { run: ['#e08f35', '#c4631d', '#a04c12'], ride: ['#93ee52', '#5fbf38', '#3d8f22'], walk: ['#4fc3ea', '#2590c4', '#166a96'], gym: ['#f2c641', '#d79c1c', '#a37410'], football: ['#4fd6c4', '#1fa293', '#0f6f64'], other: ['#c98bea', '#9a55c4', '#6f3496'] }
function card(g: G, a: Activity, s: Scene) {
  const { w, h } = CARD, k = s.look.paint, [light, deep, line] = (k === 'classic' ? CLASSIC : HUE)[a.sport], shape = s.tracks.get(a.id)?.shape, way = hasWay(a)
  // Dark labels and white numbers on the classic cards, as in the older Garmin share.
  const big = k === 'white' ? '#1b1f27' : '#fff', small = k === 'classic' ? '#1c1408' : k === 'white' ? '#4b5362' : '#fff', trail = k === 'glass' ? '#fff' : k === 'white' ? light : line
  g.save(); g.shadowColor = 'rgb(0 0 0 / .32)'; g.shadowBlur = 26; g.shadowOffsetY = 10; g.beginPath(); g.roundRect(0, 0, w, h, 24)
  if (k === 'glass') { g.shadowColor = 'transparent'; g.fillStyle = 'rgb(14 18 28 / .46)'; g.fill(); g.strokeStyle = 'rgb(255 255 255 / .55)'; g.lineWidth = 2.5; g.stroke() } else { g.fillStyle = k === 'white' ? '#fff' : slope(g, 0, 0, w, h, [0, light], [1, deep]); g.fill() } g.restore()
  if (k === 'white') { g.fillStyle = light; g.beginPath(); g.roundRect(0, 0, 12, h, [24, 0, 0, 24]); g.fill() }
  if (s.look.route && shape) { g.save(); g.translate(104, 58); trace(g, shape, 150); g.strokeStyle = trail; g.globalAlpha = k === 'glass' || k === 'white' ? 0.35 : 0.55; g.lineWidth = a.sport === 'football' ? 1 : 3.5; g.stroke(); g.restore() }
  g.textAlign = 'left'; g.fillStyle = small
  icon(g, s.icons[a.sport], 24, 14, 32); g.font = font(600, 21); g.fillText(fit(g, a.name, w - 94), 66, 38); g.fillStyle = big
  g.font = font(500, 78); g.fillText(way ? dist(a) : String(Math.max(1, Math.round(a.sec / 60))), 24, 134, 246); g.font = font(550, 19); g.fillText(way ? 'KILOMETRES' : 'MINUTES', 27, 166)
  statsOf(a, s.look.stats, s.ceil).filter(([n]) => n !== 'Distance').slice(0, 4).forEach(([n, v], i) => { const y = 84 + i * 36; g.font = font(600, 17); g.fillStyle = small; g.textAlign = 'left'; g.fillText(n.toUpperCase(), 288, y); g.fillStyle = big; g.font = font(700, 21); g.textAlign = 'right'; g.fillText(v, w - 22, y) })
}
function foot(g: G, s: Scene, main: Activity, w: number, y: number) {
  const st = statsOf(main, s.look.stats, s.ceil).slice(0, 3), left = (w - 940) / 2, col = 940 / Math.max(1, st.length)
  g.fillStyle = '#fff'; g.textAlign = 'center'; line(g, s.look.title.trim() || nameOf(main), w / 2, y, 940, 800, 72, true)
  st.forEach(([k, v], i) => { const x = left + col * (i + 0.5); g.font = font(550, 29); g.fillText(k.toUpperCase(), x, y + 62); g.font = font(800, 46); g.fillText(v, x, y + 112, col - 24); if (i) g.fillRect(left + col * i - 1, y + 36, 3, 80) })
  if (s.look.date) { g.font = font(600, 23); g.fillText(s.date, w / 2, y + 158) }
}
function heart(g: G, s: Scene, main: Activity, x: number, y: number, w: number, h: number) {
  const st = s.tracks.get(main.id)!, pts = st.t.map((t, i) => [t, st.hr[i]] as const).filter((p): p is readonly [number, number] => p[1] != null), end = pts.at(-1)![0] || 1
  const lo = Math.min(...pts.map(p => p[1]), s.ceil - 20), hi = Math.max(...pts.map(p => p[1]), s.ceil + 10), px = (t: number) => x + 34 + (t / end) * (w - 68), py = (v: number) => y + h - 40 - ((v - lo) / (hi - lo)) * (h - 170)
  g.save(); g.fillStyle = 'rgb(12 16 24 / .62)'; g.beginPath(); g.roundRect(x, y, w, h, 34); g.fill()
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(700, 32); g.fillText('Heart rate', x + 34, y + 56)
  const b = split(main, s.ceil), k = s.ceil; g.textAlign = 'right'; g.font = font(600, 27); g.fillText(b ? `${Math.round((b.below + b.band) / 60)} of ${Math.round((b.below + b.band + b.above) / 60)} min under ${k}` : `${main.hr ?? ''} bpm average`, x + w - 34, y + 56, w * 0.6)
  const line = (over: boolean) => { g.save(); g.beginPath(); if (over) g.rect(x, y, w, py(k) - y); else g.rect(x, py(k), w, h); g.clip(); g.beginPath(); pts.forEach(([t, v]) => g.lineTo(px(t), py(v))); g.strokeStyle = over ? '#ff8d86' : '#6db8ff'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke(); g.restore() }
  line(false); line(true)
  g.setLineDash([12, 10]); g.strokeStyle = '#fff'; g.globalAlpha = 0.85; g.lineWidth = 2.5; g.beginPath(); g.moveTo(px(0), py(k)); g.lineTo(px(end), py(k)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1
  g.font = font(700, 24); g.textAlign = 'left'; const tag = `${k} ceiling`, tw = g.measureText(tag).width; g.fillStyle = 'rgb(12 16 24 / .6)'; g.beginPath(); g.roundRect(px(0) - 8, py(k) - 42, tw + 16, 34, 10); g.fill(); g.fillStyle = '#fff'; g.fillText(tag, px(0), py(k) - 17); g.restore()
}

/** A round watch showing the activity, with the average heart rate on the rim. */
function watch(g: G, s: Scene, main: Activity, cx: number, cy: number, R: number) {
  const st = new Map(statsOf(main, STATS.map(x => x[0]), s.ceil)), way = hasWay(main), k = R / 330, at = (v: number) => Math.PI * (0.75 + 1.5 * Math.min(1, Math.max(0, (v - 90) / 100)))
  g.save(); g.shadowColor = 'transparent'; g.translate(cx, cy); g.scale(k, k)
  g.fillStyle = slope(g, -170, 0, 170, 0, [0, '#15181f'], [0.5, '#343a47'], [1, '#15181f']); g.beginPath(); g.roundRect(-165, -430, 330, 860, 60); g.fill()
  for (const [x, y] of [[-352, -120], [-352, 0], [-352, 120], [338, -110], [338, 110]]) { g.fillStyle = '#6d7585'; g.beginPath(); g.roundRect(x, y - 26, 16, 52, 7); g.fill() }
  g.save(); g.shadowColor = 'rgb(0 0 0 / .5)'; g.shadowBlur = 50; g.shadowOffsetY = 18; g.fillStyle = slope(g, -330, -330, 330, 330, [0, '#8d95a5'], [0.5, '#3b414d'], [1, '#767e8e']); g.beginPath(); g.arc(0, 0, 340, 0, 7); g.fill(); g.restore()
  g.fillStyle = '#0a0c11'; g.beginPath(); g.arc(0, 0, 306, 0, 7); g.fill()
  g.lineWidth = 20; g.lineCap = 'butt'; for (const [a, b, c] of [[90, s.ceil - 10, '#4d6f94'], [s.ceil - 10, s.ceil, '#38a3ff'], [s.ceil, 190, '#ff6a6e']] as const) { g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 278, at(a) + 0.012, at(b) - 0.012); g.stroke() }
  if (main.hr) { const a = at(main.hr); g.save(); g.rotate(a); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(262, 0); g.lineTo(226, -15); g.lineTo(226, 15); g.fill(); g.restore() }
  g.textAlign = 'center'; g.fillStyle = '#fff'; icon(g, s.icons[main.sport], -24, -226, 48); g.font = font(700, 158); g.fillText(way ? dist(main) : clock(main.sec), 0, 16, 420); g.fillStyle = '#aab3c2'; g.font = font(600, 30); g.fillText(way ? 'km' : 'time', 0, 58)
  g.fillStyle = '#2b313d'; g.fillRect(-190, 82, 380, 2); const two: [string, string | undefined][] = [['Time', way ? st.get('Time') : st.get('Calories')], ['Pace', st.get('Pace') ?? st.get('Speed')]]
  two.forEach(([n, v], i) => { if (!v) return; const x = way ? (i ? 98 : -98) : 0; g.fillStyle = '#fff'; g.font = font(700, 48); g.fillText(v.replace('/km', ''), x, 142, 180); g.fillStyle = '#aab3c2'; g.font = font(600, 24); g.fillText(i ? (st.has('Speed') ? 'speed' : 'pace') : way ? n.toLowerCase() : 'calories', x, 174) })
  if (main.hr) { g.fillStyle = '#fff'; g.font = font(700, 44); g.fillText(String(main.hr), 0, 236); g.fillStyle = '#aab3c2'; g.font = font(600, 22); g.fillText('bpm', 0, 262) }
  if (s.look.tag === 'garmin') { g.fillStyle = '#e8ecf3'; g.font = font(700, 20); g.letterSpacing = '5px'; g.fillText('GARMIN', 0, -146); g.letterSpacing = '0px' } g.restore()
}
/** A race number pinned to the picture, with the distance as the number. */
function bib(g: G, s: Scene, main: Activity, cx: number, cy: number, k: number) {
  const way = hasWay(main), [light, deep] = HUE[main.sport], st = statsOf(main, s.look.stats, s.ceil).filter(([n]) => n !== (way ? 'Distance' : 'Time')).slice(0, 4), W = 860, H = 620
  g.save(); g.translate(cx, cy); g.rotate(-0.045); g.scale(k, k); g.translate(-W / 2, -H / 2); g.shadowColor = 'rgb(0 0 0 / .4)'; g.shadowBlur = 40; g.shadowOffsetY = 18; g.fillStyle = '#fdfdfb'; g.beginPath(); g.roundRect(0, 0, W, H, 22); g.fill(); g.shadowColor = 'transparent'
  g.fillStyle = slope(g, 0, 0, W, 0, [0, light], [1, deep]); g.beginPath(); g.roundRect(0, 0, W, 132, [22, 22, 0, 0]); g.fill()
  g.fillStyle = '#fff'; g.textAlign = 'center'; line(g, s.look.title.trim() || nameOf(main), W / 2, 84, W - 150, 800, 58, true)
  g.fillStyle = '#171b23'; g.font = font(850, 300); g.fillText(way ? dist(main) : String(Math.round(main.sec / 60)), W / 2, 388, W - 90); g.font = font(700, 34); g.fillStyle = '#5a6272'; g.fillText([way ? 'kilometres' : 'minutes', s.look.date ? s.date : ''].filter(Boolean).join(', '), W / 2, 442)
  g.setLineDash([9, 10]); g.strokeStyle = '#c4cad4'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 476); g.lineTo(W - 30, 476); g.stroke(); g.setLineDash([])
  st.forEach(([n, v], i) => { const col = (W - 130) / st.length, x = 65 + col * (i + 0.5); g.fillStyle = '#5a6272'; g.font = font(600, 24); g.fillText(n, x, 520); g.fillStyle = '#171b23'; g.font = font(800, 42); g.fillText(v, x, 568, col - 18) })
  for (const [x, y] of [[40, 40], [W - 40, 40], [38, H - 34], [W - 38, H - 34]]) { g.fillStyle = '#d5dae2'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.strokeStyle = '#8a92a1'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 24, y + 7); g.lineTo(x + 24, y - 7); g.stroke() } g.restore()
}
const printSize = (look: Look): [number, number] => { const [w, h] = SIZE[look.format], FH = Math.min(h * (look.format === 'story' ? 0.62 : 0.86), 1080); return [Math.min(FH * 0.84, w * 0.86), FH] }
/** The background or photo again, smaller, inside a white frame with a written line under it. */
function print(copy: HTMLCanvasElement, g: G, s: Scene, main: Activity, w: number, h: number) {
  const [FW, FH] = printSize(s.look), pw = FW - 68, ph = FH - 238, k = Math.max(pw / copy.width, ph / copy.height), sw = pw / k, sh = ph / k
  g.save(); g.translate(w / 2, h / 2); g.rotate(-0.05); g.translate(-FW / 2, -FH / 2); g.shadowColor = 'rgb(0 0 0 / .45)'; g.shadowBlur = 46; g.shadowOffsetY = 20; g.fillStyle = '#fcfbf7'; g.fillRect(0, 0, FW, FH); g.shadowColor = 'transparent'
  g.drawImage(copy, (copy.width - sw) / 2, (copy.height - sh) / 2, sw, sh, 34, 34, pw, ph)
  const shape = s.tracks.get(main.id)?.shape; if (s.look.route && shape && main.sport !== 'football') { const z = Math.min(pw, ph) * 0.62; g.save(); g.translate(34 + (pw - z) / 2, 34 + (ph - z) / 2); trace(g, shape, z); g.strokeStyle = '#fff'; g.lineWidth = 9; g.shadowColor = 'rgb(0 0 0 / .5)'; g.shadowBlur = 14; g.stroke(); g.restore() }
  g.fillStyle = '#20242c'; g.textAlign = 'left'; line(g, s.look.title.trim() || nameOf(main), 38, FH - 128, pw, 750, 52, true); g.fillStyle = '#4b5362'; g.font = font(650, 31); g.fillText(fit(g, statsOf(main, s.look.stats, s.ceil).slice(0, 3).map(x => x[1]).join(',  '), pw), 38, FH - 80); if (s.look.date) { g.font = font(550, 26); g.fillText(s.date, 38, FH - 38) } g.restore()
}
/** A magazine cover: the title as the masthead, the numbers as cover lines. */
function cover(g: G, s: Scene, main: Activity, w: number, h: number) {
  const story = s.look.format === 'story', x = 60, way = hasWay(main), st = statsOf(main, s.look.stats, s.ceil).filter(([n]) => n !== (way ? 'Distance' : 'Time')).slice(0, 5), low = h - (story ? 300 : 70), words = (s.look.title.trim() || nameOf(main)).toUpperCase().split(/\s+/), max = w - 2 * x - 40
  // A long name goes on two lines, split where both are about as long.
  g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = font(900, 100); const wide = (t: string) => g.measureText(t).width, whole = words.join(' '), cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]), rows = wide(whole) > max * 0.85 && cuts.length ? cuts.sort((a, b) => Math.max(...a.map(wide)) - Math.max(...b.map(wide)))[0] : [whole]
  const size = Math.min(w === 1920 ? 210 : 230, rows.length > 1 ? 150 : 999, (100 * max) / Math.max(...rows.map(wide))); g.font = font(900, size); let top = (story ? 150 : 56) + size * 0.76; rows.forEach((t, i) => { if (i) top += size * 0.9; g.fillText(t, x - size * 0.05, top) })
  g.font = font(650, 28); if (s.look.date) g.fillText(s.date, x, top + 52); g.fillRect(x, top + 76, w - 2 * x, 4)
  g.fillStyle = '#ffe14a'; g.font = font(850, 190); const big = way ? dist(main) : clock(main.sec), y = low - st.length * 62 - 30; g.fillText(big, x - 6, y, w - 260); const bw = Math.min(w - 260, g.measureText(big).width); if (way) { g.font = font(800, 54); g.fillText('km', x + bw + 8, y) }
  st.forEach(([n, v], i) => { const q = y + 64 + i * 62; g.fillStyle = '#fff'; g.font = font(800, 44); g.fillText(v, x, q); const vw = g.measureText(v).width; g.font = font(550, 30); g.fillText(n, x + vw + 16, q) })
  g.fillStyle = '#fff'; g.fillRect(w - 250, low - 104, 190, 110); g.fillStyle = '#12161e'; let q = w - 236; for (const c of String(main.id).padEnd(24, '1371').slice(0, 24)) { const b = 2 + (Number(c) % 4); if (q + b > w - 74) break; g.fillRect(q, low - 92, b, 70); q += b + 3 } g.font = font(650, 16); g.textAlign = 'center'; g.fillText(dateDigits(main), w - 155, low - 4)
}
const dateDigits = (a: Activity) => a.start.slice(0, 10).replaceAll('-', ' ')

/** Styles that are one thing you can move, resize and make see-through. */
const OBJECT = new Set<Style>(['route', 'heart', 'watch', 'bib', 'print'])
export const canMove = (k: Style) => OBJECT.has(k) || isArt(k)
export const canFade = (k: Style) => canMove(k) || k === 'cards' || k === 'cutout'
export interface Box { x: number; y: number; w: number; h: number }
const sheet = (W: number, H: number) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c }

const photoId = new WeakMap<ImageBitmap, number>(); let photos = 0
const layers = new Map<string, { key: string; cv: HTMLCanvasElement }>()
/** Photo, background mix and effect. Kept between draws, so moving a style stays smooth. */
function baseOf(s: Scene, W: number, H: number, scale: number) {
  const { look, photo } = s, [w, h] = SIZE[look.format], own = ownOf(s), back = backOf(s), slot = scale < 1 ? 'small' : 'big'
  if (photo && !photoId.has(photo)) photoId.set(photo, ++photos)
  const key = JSON.stringify([W, H, photo && photoId.get(photo), back, own.colors, lead(s.acts)?.id, own.shape?.length, own.hr?.length, photo && [look.filter, look.zoom, look.pan, look.mix, look.blend], look.fx, look.fxMix]), had = layers.get(slot)
  if (had?.key === key) return had.cv
  const cv = had?.cv ?? sheet(W, H); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
  const g = cv.getContext('2d')!; g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, w, h)
  if (photo) {
    const b = frameOf(photo, look), put = () => g.drawImage(photo, b.x, b.y, b.w, b.h); g.fillStyle = '#11151c'; g.fillRect(0, 0, w, h); put(); tint(g, w, h, look.filter, put)
    if (look.mix > 0 && back !== 'clear') {
      const top = sheet(W, H), t = top.getContext('2d')!, m = look.mix; t.setTransform(scale, 0, 0, scale, 0, 0); paintBack(t, w, h, back, own); g.save()
      if (look.blend === 'below' || look.blend === 'edges') {
        t.globalCompositeOperation = 'destination-in'
        if (look.blend === 'below') t.fillStyle = slope(t, 0, h * (1.12 - m * 1.24) - h * 0.16, 0, h * (1.12 - m * 1.24) + h * 0.16, [0, 'rgb(0 0 0 / 0)'], [1, '#000'])
        else { const R = Math.hypot(w, h) / 2, r0 = R * (1 - m) * 0.95, e = t.createRadialGradient(w / 2, h / 2, r0, w / 2, h / 2, r0 + R * 0.36); e.addColorStop(0, 'rgb(0 0 0 / 0)'); e.addColorStop(1, '#000'); t.fillStyle = e }
        t.fillRect(0, 0, w, h)
      } else { g.globalAlpha = m; g.globalCompositeOperation = ({ fade: 'source-over', light: 'screen', rich: 'overlay', dark: 'multiply' } as const)[look.blend] }
      g.drawImage(top, 0, 0, w, h); g.restore()
    }
  } else paintBack(g, w, h, back, own)
  paintFx(g, w, h, look.fx, look.fxMix); layers.set(slot, { key, cv }); return cv
}

/** Draws the picture and tells where the movable style is. */
export function drawPicture(cv: HTMLCanvasElement, s: Scene, style: Style = s.look.style, scale = 1): Box | null {
  const { look } = s, [w, h] = SIZE[look.format], g = cv.getContext('2d')!, W = Math.round(w * scale), H = Math.round(h * scale), clear = !s.photo && look.back === 'clear', main = lead(s.acts), low = h - (look.format === 'story' ? 330 : 190), x0 = (w - 960) / 2
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
  const base = baseOf(s, W, H, scale); g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, w, h); g.textBaseline = 'alphabetic'; g.drawImage(base, 0, 0, w, h)
  const footed = !canMove(style) || (isArt(style) ? pieceOf(style).foot : style === 'route' || style === 'heart' || style === 'watch')
  if (style === 'print') { if (!clear) { g.fillStyle = 'rgb(14 18 26 / .5)'; g.fillRect(0, 0, w, h) } }
  else if (style === 'day' && !clear && !s.photo) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = slope(g, 0, 0, 0, h, [0, '#8a6b86'], [1, '#56607c']); g.fillRect(0, 0, w, h); g.restore() }
  else if (!clear && footed && style !== 'cutout') { const r = style === 'poster' || style === 'cover' ? 760 : style === 'day' ? h : 480; g.fillStyle = slope(g, 0, h - r, 0, h, [0, style === 'day' ? 'rgb(12 16 24 / .35)' : 'rgb(12 16 24 / 0)'], [0.55, 'rgb(12 16 24 / .5)'], [1, 'rgb(12 16 24 / .78)']); g.fillRect(0, h - r, w, r) }
  // White text on a see-through picture needs its own shadow, whatever it is placed on.
  if (style === 'cover' && !clear) { g.fillStyle = slope(g, 0, 0, 0, 460, [0, 'rgb(12 16 24 / .55)'], [1, 'rgb(12 16 24 / 0)']); g.fillRect(0, 0, w, 460) }
  if (clear) { g.shadowColor = 'rgb(0 0 0 / .55)'; g.shadowBlur = 16 * scale; g.shadowOffsetY = 2 * scale }

  /** Paints on its own sheet first when see-through, so overlapping parts do not show through each other. */
  const soft = (paint: (c: G) => void) => {
    if (look.artSee >= 0.995) { g.save(); g.shadowColor = 'transparent'; paint(g); g.restore(); return }
    const top = sheet(W, H), c = top.getContext('2d')!; c.setTransform(scale, 0, 0, scale, 0, 0); paint(c); g.save(); g.shadowColor = 'transparent'; g.globalAlpha = look.artSee; g.drawImage(top, 0, 0, w, h); g.restore()
  }
  /** One object around its centre, where and how big you put it. */
  const object = (cx: number, cy: number, bw: number, bh: number, paint: (c: G) => void): Box => {
    const k = look.artSize, X = Math.min(w, Math.max(0, cx + look.artAt.x)), Y = Math.min(h, Math.max(0, cy + look.artAt.y))
    soft(c => { c.translate(X, Y); c.scale(k, k); c.translate(-cx, -cy); paint(c) }); return { x: X - (bw * k) / 2, y: Y - (bh * k) / 2, w: bw * k, h: bh * k }
  }
  let box: Box | null = null
  if (style === 'day') {
    const xs = look.tiles.map(k => [k, tileOf(s.day, k)] as const).filter((t): t is readonly [Tile, [string, string]] => !!t[1]), cols = look.format === 'wide' ? 3 : 2, rows = Math.max(1, Math.ceil(xs.length / cols)), gap = 24
    const first = look.format === 'story' ? 420 : look.format === 'portrait' ? 310 : 290, floor = h - (look.format === 'story' ? 330 : main ? 150 : 70), tw = (960 - gap * (cols - 1)) / cols, th = Math.min(340, (floor - first - gap * (rows - 1)) / rows), top = first + (floor - first - rows * th - gap * (rows - 1)) / 2
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(800, 84, true); g.fillText(fit(g, look.title.trim() || 'My day', 780), x0, top - 90); if (look.date) { g.font = font(600, 30); g.fillText(s.date, x0 + 4, top - 38) }
    xs.forEach(([k, [name, v]], i) => { const x = x0 + (i % cols) * (tw + gap), y = top + Math.floor(i / cols) * (th + gap), last = i === xs.length - 1 && cols === 2 && i % 2 === 0, bw = last ? 960 : tw; g.save(); g.shadowColor = 'transparent'; g.fillStyle = 'rgb(12 16 24 / .55)'; g.beginPath(); g.roundRect(x, y, bw, th, 32); g.fill(); g.fillStyle = '#fff'; icon(g, s.icons[k], x + 28, y + 26, 40); g.font = font(600, 27); g.fillText(name, x + 82, y + 56); g.font = font(750, Math.min(76, th * 0.36)); g.fillText(v, x + 28, y + th - 34, bw - 56); g.restore() })
    if (main) { g.fillStyle = '#fff'; g.font = font(700, 34); g.fillText(fit(g, [nameOf(main), ...statsOf(main, look.stats, s.ceil).slice(0, 2).map(x => x[1])].join(', '), 960), x0 + 4, h - (look.format === 'story' ? 250 : 78)) }
  } else if (main) {
    if (style === 'cards') soft(c => s.acts.forEach((a, i) => { const p = spotOf(look, a.id, i); c.save(); c.translate(p.x, p.y); c.rotate((TILT[i % 4] * Math.PI) / 180); c.scale(look.artSize, look.artSize); c.translate(-CARD.w / 2, -CARD.h / 2); card(c, a, s); c.restore() }))
    if (style === 'route') {
      const top = 90, room = low - 110 - top, size = Math.min(room, w - 240, 900), shape = s.tracks.get(main.id)!.shape!, cy = top + room / 2
      box = object(w / 2, cy, size, size, c => {
        c.translate((w - size) / 2, cy - size / 2); const [a, b] = trace(c, shape, size)
        c.shadowColor = 'rgb(0 0 0 / .4)'; c.shadowBlur = 22 * scale; c.strokeStyle = '#fff'; c.lineWidth = main.sport === 'football' ? 7 : 19; c.stroke(); c.shadowColor = 'transparent'; c.strokeStyle = HUE[main.sport][0]; c.lineWidth = main.sport === 'football' ? 3.5 : 11; c.stroke()
        for (const [p, f] of [[b, '#1b1f27'], [a, '#4fa83c']] as const) { c.fillStyle = '#fff'; c.beginPath(); c.arc(p[0], p[1], 19, 0, 7); c.fill(); c.fillStyle = f; c.beginPath(); c.arc(p[0], p[1], 12, 0, 7); c.fill() }
      })
    }
    if (style === 'heart') { const ph = Math.min(620, low - 110 - 150), y = look.format === 'story' ? (low - 110 - ph) / 2 + 60 : low - 110 - ph; box = object(w / 2, y + ph / 2, 940, ph, c => heart(c, s, main, x0 + 10, y, 940, ph)) }
    if (style === 'watch') { const room = low - 100, R = Math.min(room * 0.375, w * 0.36); box = object(w / 2, room / 2 + 14, R * 2.1, R * 2.6, c => watch(c, s, main, w / 2, room / 2 + 14, R)) }
    if (style === 'bib') { const k = w === 1920 ? 1.15 : 1.06; box = object(w / 2, h / 2, 860 * k, 620 * k, c => bib(c, s, main, w / 2, h / 2, k)) }
    if (style === 'print') { const [FW, FH] = printSize(look), src = clear ? sheet(W, H) : base; if (clear) { const c = src.getContext('2d')!; c.setTransform(scale, 0, 0, scale, 0, 0); paintBack(c, w, h, 'dawn', ownOf(s)) } box = object(w / 2, h / 2, FW, FH, c => print(src, c, s, main, w, h)) }
    if (isArt(style)) {
      const p = pieceOf(style), room = p.foot ? low - 190 : h - (look.format === 'story' ? 420 : 100), k = Math.min(room / p.h, (w - (style === 'bar' ? 116 : 170)) / p.w, look.format === 'post' || look.format === 'wide' ? 1.1 : 1.25), cy = style === 'bar' ? h - (look.format === 'story' ? 380 : 170) : p.foot ? 70 + (low - 150) / 2 - 10 : h / 2
      box = object(w / 2, cy, p.w * k, p.h * k, c => { c.translate(w / 2, cy); c.rotate((p.tilt * Math.PI) / 180); c.scale(k, k); c.translate(-p.w / 2, -p.h / 2); p.paint(c, s, main, base) })
    }
    if (style === 'cutout') soft(c => { // the picture shows through the number
      const story = h > w * 1.4, [a, b] = hasWay(main) ? dist(main).split('.') : [clock(main.sec), ''], rows = story && b ? [a, `.${b}`] : [b ? `${a}.${b}` : a], top = sheet(W, H), t = top.getContext('2d')!; t.setTransform(scale, 0, 0, scale, 0, 0); t.fillStyle = 'rgb(12 15 22 / .9)'; t.fillRect(0, 0, w, h); t.globalCompositeOperation = 'destination-out'; t.fillStyle = '#000'; t.textAlign = 'center'
      t.font = font(900, 100); const size = Math.min((100 * (w - 90)) / Math.max(...rows.map(x => t.measureText(x).width)), ((low - 150) / rows.length) * 1.3); t.font = font(900, size); const step = size * 0.8; rows.forEach((x, i) => t.fillText(x, w / 2, (low - 60) / 2 + size * 0.36 + (i - (rows.length - 1) / 2) * step)); c.drawImage(top, 0, 0, w, h)
    })
    if (style === 'poster') {
      const way = hasWay(main), x0 = look.format === 'wide' ? 96 : 60, st = statsOf(main, look.stats, s.ceil).filter(([k]) => k !== (way ? 'Distance' : 'Time')).slice(0, 6), rows = Math.ceil(st.length / 3), base = h - (look.format === 'story' ? 200 : 70) - (look.date ? 52 : 0) - rows * 112
      g.fillStyle = '#fff'; g.textAlign = 'left'; line(g, look.title.trim() || nameOf(main), x0, base - 270, 900, 800, 60, true)
      g.font = font(750, 270); const big = way ? dist(main) : clock(main.sec), bw = Math.min(790, g.measureText(big).width); g.fillText(big, x0 - 8, base - 40, 790); if (way) { g.font = font(700, 62); g.fillText('km', x0 + bw + 14, base - 40) }
      st.forEach(([k, v], i) => { const x = x0 + (i % 3) * 320, y = base + 40 + Math.floor(i / 3) * 112; g.font = font(600, 25); g.fillText(k.toUpperCase(), x, y); g.font = font(800, 48); g.fillText(v, x, y + 50, 296) })
      if (look.date) { g.font = font(600, 26); g.fillText(s.date, x0, h - (look.format === 'story' ? 200 : 60)) }
    } else if (style === 'cover') cover(g, s, main, w, h)
    else if (footed) foot(g, s, main, w, low)
  }
  if (look.tag !== 'none') { // Written in this app's own letters, not Garmin's logo file.
    const own = look.tag === 'own' ? look.tagText.trim() || OWN_TAG : '', text = look.tag === 'garmin' ? 'GARMIN' : own || 'SundarX Health'
    g.save(); g.shadowColor = 'transparent'; g.font = font(700, 36); g.letterSpacing = look.tag === 'garmin' ? '3px' : own ? '1.5px' : '0px'
    const tall = Math.max(214, Math.min(420, g.measureText(text).width + 64)); g.fillStyle = '#000'; g.fillRect(w - 68, 60, 68, tall); g.translate(w - 34, 60 + tall / 2); g.rotate(Math.PI / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, 1, 2, tall - 40); g.letterSpacing = '0px'; g.restore()
  }
  g.shadowColor = 'transparent'; return box
}

/* The photo and its layout stay in this browser, one record per day. */
export interface Kept { photo: Blob | null; look: Look; off: number[] }
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('maf-year-pictures', 1); r.onupgradeneeded = () => r.result.createObjectStore('days'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  try { return await new Promise<T>((ok, no) => { const t = d.transaction('days', mode), r = f(t.objectStore('days')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error) }) } finally { d.close() }
}
export const keep = (day: string, k: Kept) => run('readwrite', s => s.put(k, day))
export const kept = (day: string) => run<Kept | undefined>('readonly', s => s.get(day))
/** A kept look may come from an older version of the app. */
export function readLook(x: unknown): Look {
  const n = newLook(), o = (x && typeof x === 'object' ? x : {}) as Partial<Look>, one = <T extends string>(v: unknown, all: [T, string][], d: T) => (all.some(a => a[0] === v) ? (v as T) : d)
  const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : d), at = o.artAt && Number.isFinite(o.artAt.x) && Number.isFinite(o.artAt.y) ? o.artAt : n.artAt
  // The tag used to be on or off.
  const tag = (o.tag as unknown) === false ? 'none' : one(o.tag, TAGS, n.tag)
  return { ...n, ...o, mix: num(o.mix, 0, 1, n.mix), blend: one(o.blend, BLENDS, n.blend), fx: one(o.fx, EFFECTS, n.fx), fxMix: num(o.fxMix, 0.1, 1, n.fxMix), tagText: typeof o.tagText === 'string' ? o.tagText.slice(0, 20) : n.tagText, artAt: at, artSize: num(o.artSize, 0.4, 1.6, 1), artSee: num(o.artSee, 0.2, 1, 1), tag, paint: one(o.paint, PAINTS, n.paint), colors: [hex(o.colors?.[0], n.colors[0]), hex(o.colors?.[1], n.colors[1])], style: one(o.style, STYLES, n.style), format: one(o.format, FORMATS, n.format), back: one(o.back, BACKS, n.back), filter: one(o.filter, FILTERS, n.filter), stats: Array.isArray(o.stats) ? o.stats : n.stats, tiles: Array.isArray(o.tiles) ? o.tiles : n.tiles }
}
/** HEIC and HEIF photos, as Samsung and Apple phones save them. Told by the first bytes, because the file type is often missing. */
export async function isHeic(file: Blob) {
  const s = String.fromCharCode(...new Uint8Array(await file.slice(4, 12).arrayBuffer()))
  return s.startsWith('ftyp') && ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'].includes(s.slice(4))
}
/** Most browsers cannot open HEIC. The decoder is large, so it is fetched only when such a photo is chosen. */
async function openPhoto(file: Blob) {
  try { return await createImageBitmap(file) } catch (e) {
    if (!(await isHeic(file))) throw e
    return (await import('heic-to')).heicTo({ blob: file, type: 'bitmap' })
  }
}
/** Made smaller before it is kept. Drawing it again also drops the place and camera details inside the file. */
export async function readPhoto(file: Blob) {
  const full = await openPhoto(file), k = Math.min(1, 2200 / Math.max(full.width, full.height)), c = document.createElement('canvas')
  c.width = Math.round(full.width * k); c.height = Math.round(full.height * k); c.getContext('2d')!.drawImage(full, 0, 0, c.width, c.height); full.close()
  return new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('empty'))), 'image/jpeg', 0.9))
}
