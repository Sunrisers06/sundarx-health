import type { Activity, Stream } from '../shared/types.ts'
import { split } from '../shared/maf.ts'
import { clock, pace } from './format.ts'
import { disc, fit, font, icon, lin, line, poly, shade, shine, TAU, trace, type G } from './pen.ts'
import { dist, hasWay, HUE, nameOf, PACED, STATS, statsOf, type Scene } from './picture.ts'

/** Styles that are one object on the picture. Each is drawn in its own box, so it can be moved and made bigger or smaller. */
export type Art = 'bar' | 'ring' | 'splits' | 'medal' | 'ticket' | 'stamp' | 'news' | 'receipt' | 'comic' | 'board' | 'neon' | 'dogtag'
export interface Piece { w: number; h: number; tilt: number; foot: boolean; paint: (g: G, s: Scene, a: Activity, base: HTMLCanvasElement) => void }

/** Time for each full kilometre. Standing still with the watch paused is not counted. */
export function splitsOf(t: Pick<Stream, 't' | 'dist'> | null | undefined): number[] {
  const out: number[] = []; if (!t) return out
  let clockAt = 0, from = 0, next = 1000
  for (let i = 1; i < t.t.length; i++) {
    const m = t.dist[i] - t.dist[i - 1], raw = t.t[i] - t.t[i - 1], sec = raw > 30 && m < 10 ? 0 : raw
    while (m > 0 && t.dist[i] >= next) { const at = clockAt + (sec * (next - t.dist[i - 1])) / m; out.push(at - from); from = at; next += 1000 }
    clockAt += sec
  }
  return out
}
/** Not more than ten rows: long runs are shown in steps of 2, 5 or 10 km. */
export function rowsOf(km: number[]): { label: string; sec: number }[] {
  const step = [1, 2, 5, 10, 20].find(n => km.length / n <= 10) ?? 20
  return Array.from({ length: Math.floor(km.length / step) }, (_, i) => ({ label: step === 1 ? `${i + 1}` : `${i * step + 1} to ${(i + 1) * step}`, sec: km.slice(i * step, (i + 1) * step).reduce((a, b) => a + b, 0) / step }))
}
const titled = (s: Scene, a: Activity) => s.look.title.trim() || nameOf(a)
const big = (a: Activity): [string, string] => (hasWay(a) ? [dist(a), 'km'] : [clock(a.sec), ''])
const others = (s: Scene, a: Activity) => statsOf(a, s.look.stats, s.ceil).filter(([n]) => n !== (hasWay(a) ? 'Distance' : 'Time'))
/** A football game crosses the same field again and again, so its line says little in a small space. */
const shapeOf = (s: Scene, a: Activity) => (s.look.route && a.sport !== 'football' ? s.tracks.get(a.id)?.shape : null)
function bars(g: G, a: Activity, x: number, y: number, w: number, h: number, up = false) { let q = 0; const id = String(a.id).padEnd(60, '13712'); for (let i = 0; q < w - 6; i++) { const b = 2 + (Number(id[i % 60]) % 4) * 1.6; if (up) g.fillRect(x, y + q, h, Math.min(b, w - q)); else g.fillRect(x + q, y, Math.min(b, w - q), h); q += b + 4 } }
/** Fills a box with the middle of the picture behind it. */
function pic(g: G, base: HTMLCanvasElement, x: number, y: number, w: number, h: number, s: Scene) {
  if (!s.photo && s.look.back === 'clear') { g.fillStyle = lin(g, x, y, x, y + h, ['#f7b7a8', '#5d7398']); g.fillRect(x, y, w, h); return }
  const k = Math.max(w / base.width, h / base.height), sw = w / k, sh = h / k; g.drawImage(base, (base.width - sw) / 2, (base.height - sh) / 2, sw, sh, x, y, w, h)
}
const SERIF = 'Georgia, "Times New Roman", serif', MONO = 'ui-monospace, Consolas, "Courier New", monospace'

/** Lit bulbs, made by drawing the words very small and reading them back. */
function bulbs(g: G, text: string, x: number, y: number, w: number, rows: number, color: string, max = 9) {
  const c = document.createElement('canvas'), t = c.getContext('2d', { willReadFrequently: true })!; t.font = `700 ${rows * 1.32}px "Urbanist Variable", sans-serif`; const cols = Math.ceil(t.measureText(text).width) + 2, d = Math.min(max, w / cols); c.width = cols; c.height = rows + 2
  t.font = `700 ${rows * 1.32}px "Urbanist Variable", sans-serif`; t.fillStyle = '#fff'; t.textBaseline = 'alphabetic'; t.fillText(text, 1, rows); const p = t.getImageData(0, 0, cols, rows + 2).data, x0 = x + (w - cols * d) / 2; g.fillStyle = color
  for (let j = 0; j < rows + 2; j++) for (let i = 0; i < cols; i++) if (p[(j * cols + i) * 4 + 3] > 105) { g.beginPath(); g.arc(x0 + (i + 0.5) * d, y + (j + 0.5) * d, d * 0.43, 0, TAU); g.fill() }
  return (rows + 2) * d
}

const PIECES: Record<Art, Omit<Piece, 'paint'> & { paint: Piece['paint'] }> = {
  bar: { w: 960, h: 190, tilt: 0, foot: false, paint(g, s, a) {
    const p = shapeOf(s, a), st = statsOf(a, s.look.stats, s.ceil).slice(0, 4), x = p ? 200 : 42; g.fillStyle = 'rgb(12 16 24 / .66)'; g.beginPath(); g.roundRect(0, 0, 960, 190, 40); g.fill(); g.strokeStyle = 'rgb(255 255 255 / .28)'; g.lineWidth = 2; g.stroke()
    if (p) { g.save(); g.translate(34, 28); trace(g, p, 134); g.strokeStyle = HUE[a.sport][0]; g.lineWidth = 7; g.stroke(); g.restore() }
    g.fillStyle = '#fff'; g.textAlign = 'left'; if (s.look.date) { g.font = font(550, 24); g.textAlign = 'right'; g.globalAlpha = 0.85; g.fillText(s.date, 922, 58); g.globalAlpha = 1; g.textAlign = 'left' } line(g, titled(s, a), x, 60, (s.look.date ? 690 : 920) - x, 750, 36)
    const col = (922 - x) / Math.max(1, st.length); st.forEach(([n, v], i) => { g.font = font(800, st.length > 3 ? 36 : 42); g.fillText(v, x + col * i, 122, col - 22); g.globalAlpha = 0.8; g.font = font(550, 23); g.fillText(n, x + col * i, 156); g.globalAlpha = 1 })
  } },
  ring: { w: 640, h: 640, tilt: 0, foot: true, paint(g, s, a) {
    const b = split(a, s.ceil)!, all = b.below + b.band + b.above; g.save(); shade(g, 40, 14, 0.35); disc(g, 320, 320, 312, 'rgb(12 16 24 / .8)'); g.restore(); let at = -Math.PI / 2; g.lineWidth = 58; g.lineCap = 'butt'
    for (const [v, c] of [[b.below, '#7fa6cf'], [b.band, '#38a3ff'], [b.above, '#ff6a6e']] as const) { if (!v) continue; const to = at + (v / all) * TAU; g.strokeStyle = c; g.beginPath(); g.arc(320, 320, 262, at + 0.012, Math.max(at + 0.014, to - 0.012)); g.stroke(); at = to }
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = font(800, 150); g.fillText(`${Math.round(((b.below + b.band) / all) * 100)}%`, 320, 318, 380); g.font = font(600, 31); g.fillText(`of the time at ${s.ceil} or less`, 320, 366, 400)
    ;[['#7fa6cf', 'Easy', b.below], ['#38a3ff', 'In band', b.band], ['#ff6a6e', 'Above', b.above]].forEach(([c, n, v], i) => { const x = 198 + i * 122; disc(g, x, 414, 8, c as string); g.fillStyle = '#fff'; g.font = font(750, 27); g.fillText(`${Math.round((v as number) / 60)} min`, x, 452); g.font = font(550, 21); g.fillText(n as string, x, 480) })
  } },
  splits: { w: 900, h: 620, tilt: 0, foot: true, paint(g, s, a) {
    const xs = rowsOf(splitsOf(s.tracks.get(a.id))), fast = Math.min(...xs.map(x => x.sec)), gap = Math.min(64, 486 / xs.length), wide = Math.max(...xs.map(x => x.label.length)) > 2 ? 150 : 84; g.translate(0, (620 - 118 - gap * xs.length) / 2); g.fillStyle = 'rgb(12 16 24 / .7)'; g.beginPath(); g.roundRect(0, 0, 900, 118 + gap * xs.length, 36); g.fill()
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(750, 36); g.fillText('Pace of each part', 40, 64); g.textAlign = 'right'; g.font = font(550, 26); g.fillText('min per km', 860, 62)
    xs.forEach(({ label, sec }, i) => { const y = 92 + gap * i, b = gap * 0.68, len = (900 - 80 - wide - 120) * (fast / sec); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(600, Math.min(30, gap * 0.56)); g.fillText(label, 40, y + b * 0.76); g.fillStyle = sec === fast ? '#ffd45e' : HUE[a.sport][0]; g.beginPath(); g.roundRect(40 + wide, y, len, b, [4, b / 3, b / 3, 4]); g.fill(); g.fillStyle = '#fff'; g.font = font(750, Math.min(32, gap * 0.6)); g.fillText(pace(sec), 40 + wide + len + 16, y + b * 0.78) })
  } },
  medal: { w: 560, h: 800, tilt: 0, foot: true, paint(g, s, a) {
    const [n, u] = big(a), [c1, c2] = HUE[a.sport], X = 280, Y = 530, p = shapeOf(s, a)
    for (const [m, c] of [[1, c2], [-1, c1]] as const) { g.save(); g.translate(X, 0); g.scale(m, 1); g.fillStyle = c; poly(g, [-190, 0, -70, 0, 50, 330, -50, 330]); g.fill(); g.fillStyle = 'rgb(255 255 255 / .8)'; poly(g, [-142, 0, -118, 0, 10, 330, -10, 330]); g.fill(); g.restore() }
    g.fillStyle = '#c9952b'; g.beginPath(); g.roundRect(X - 66, 296, 132, 32, 16); g.fill(); g.save(); shade(g, 44, 16, 0.45); disc(g, X, Y, 252, lin(g, X - 252, Y - 252, X + 252, Y + 252, ['#ffe9a3', '#d8a137', '#fff0b8', '#b87d1f'])); g.restore(); disc(g, X, Y, 222, lin(g, X - 222, Y - 222, X + 222, Y + 222, ['#c08a28', '#f8d673', '#c9952f'])); g.strokeStyle = '#8f6114'; g.lineWidth = 3; g.beginPath(); g.arc(X, Y, 166, 0, TAU); g.stroke()
    if (p) { g.save(); g.translate(X - 125, Y - 125); trace(g, p, 250); g.strokeStyle = 'rgb(122 78 10 / .35)'; g.lineWidth = 9; g.stroke(); g.restore() }
    g.fillStyle = '#5e3d08'; g.textAlign = 'center'; line(g, n, X, Y + 42, 296, 850, 128, false, 0.4); g.font = font(750, 36); g.fillText(u || 'time', X, Y + 92)
    const round = (text: string, low: boolean) => { g.font = font(750, 30); let t = fit(g, text, 440); const total = [...t].reduce((q, c) => q + g.measureText(c).width + 3, 0) / 186; let k = -total / 2; if (low) t = t.trim(); for (const c of t) { const q = (g.measureText(c).width + 3) / 186; k += q / 2; g.save(); g.translate(X, Y); g.rotate(low ? -k : k); g.fillText(c, 0, low ? 204 : -184); g.restore(); k += q / 2 } }
    round(titled(s, a), false); if (s.look.date) round(s.date, true)
  } },
  ticket: { w: 960, h: 430, tilt: -4, foot: false, paint(g, s, a) {
    const [n, u] = big(a), [c1, c2] = HUE[a.sport], p = shapeOf(s, a), st = others(s, a).slice(0, 4); g.save(); shade(g, 44, 18, 0.42); g.fillStyle = '#fffdf8'; const edge = () => { g.beginPath(); g.moveTo(30, 0); g.lineTo(664, 0); g.arc(690, 0, 26, Math.PI, 0, true); g.lineTo(930, 0); g.arcTo(960, 0, 960, 30, 30); g.lineTo(960, 400); g.arcTo(960, 430, 930, 430, 30); g.lineTo(716, 430); g.arc(690, 430, 26, 0, Math.PI, true); g.lineTo(30, 430); g.arcTo(0, 430, 0, 400, 30); g.lineTo(0, 30); g.arcTo(0, 0, 30, 0, 30); g.closePath() }; edge(); g.fill(); g.restore()
    g.save(); edge(); g.clip(); g.fillStyle = lin(g, 0, 0, 960, 0, [c1, c2]); g.fillRect(0, 0, 960, 92); g.restore()
    g.fillStyle = '#fff'; icon(g, s.icons[a.sport], 36, 22, 48); g.textAlign = 'left'; line(g, titled(s, a), 100, 59, 540, 750, 38); g.fillStyle = '#171b23'; g.font = font(850, 150); g.fillText(n, 34, 238, 470); const bw = Math.min(470, g.measureText(n).width); g.font = font(750, 46); g.fillText(u, 46 + bw, 238)
    g.textAlign = 'right'; g.fillStyle = '#5a6272'; g.font = font(600, 23); g.fillText('Start', 650, 176); g.fillStyle = '#171b23'; g.font = font(800, 44); g.fillText(a.start.slice(11, 16), 650, 222); g.textAlign = 'left'
    g.strokeStyle = '#d6dae1'; g.lineWidth = 3; g.beginPath(); g.moveTo(36, 272); g.lineTo(650, 272); g.stroke(); st.forEach(([k, v], i) => { const x = 36 + i * (614 / st.length); g.fillStyle = '#5a6272'; g.font = font(600, 22); g.fillText(k, x, 314); g.fillStyle = '#171b23'; g.font = font(800, 36); g.fillText(v, x, 356, 614 / st.length - 16) }); if (s.look.date) { g.fillStyle = '#5a6272'; g.font = font(600, 22); g.fillText(s.date, 36, 398) }
    g.setLineDash([10, 12]); g.strokeStyle = '#b9c0cc'; g.beginPath(); g.moveTo(690, 40); g.lineTo(690, 392); g.stroke(); g.setLineDash([]); if (p) { g.save(); g.translate(730, 116); trace(g, p, 200); g.strokeStyle = c1; g.lineWidth = 9; g.stroke(); g.restore() } else { g.fillStyle = c1; icon(g, s.icons[a.sport], 760, 136, 150) } g.fillStyle = '#171b23'; bars(g, a, 728, 340, 200, 58)
  } },
  stamp: { w: 720, h: 860, tilt: 4, foot: false, paint(g, s, a, base) {
    const [n, u] = big(a), p = shapeOf(s, a); g.save(); shade(g, 40, 16, 0.42); g.fillStyle = '#fffdf6'; g.beginPath(); const q = 40, k = 13; g.moveTo(0, 0); for (let x = q / 2; x < 720; x += q) g.arc(x, 0, k, Math.PI, 0, true); g.lineTo(720, 0); for (let y = q / 2 + 10; y < 860; y += q) g.arc(720, y, k, -Math.PI / 2, Math.PI / 2, true); g.lineTo(720, 860); for (let x = 720 - q / 2; x > 0; x -= q) g.arc(x, 860, k, 0, Math.PI, true); g.lineTo(0, 860); for (let y = 860 - q / 2 - 10; y > 0; y -= q) g.arc(0, y, k, Math.PI / 2, -Math.PI / 2, true); g.closePath(); g.fill(); g.restore()
    pic(g, base, 52, 52, 616, 640, s); g.fillStyle = lin(g, 0, 52, 0, 300, ['rgb(12 16 24 / .6)', 'rgb(12 16 24 / 0)']); g.fillRect(52, 52, 616, 250); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(850, 132); g.fillText(n, 80, 178, 420); const bw = Math.min(420, g.measureText(n).width); g.font = font(750, 44); g.fillText(u, 92 + bw, 178)
    if (p) { g.save(); shine(g, 'rgb(0 0 0 / .5)', 14); g.translate(190, 270); trace(g, p, 340); g.strokeStyle = '#fff'; g.lineWidth = 9; g.stroke(); g.restore() }
    g.fillStyle = '#20242c'; line(g, titled(s, a), 54, 750, 612, 800, 46); g.fillStyle = '#4b5362'; g.font = font(600, 29); g.fillText(fit(g, others(s, a).slice(0, 3).map(x => x[1]).join(',  '), 612), 54, 800)
    g.save(); g.translate(510, 580); g.rotate(-0.25); g.strokeStyle = 'rgb(255 255 255 / .85)'; g.lineWidth = 5; for (const r of [96, 72]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke() } for (let i = 0; i < 4; i++) { g.beginPath(); for (let x = 96; x < 150; x += 6) g.lineTo(x, -36 + i * 24 + 6 * Math.sin(x / 12)); g.stroke() } g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = font(800, 25); const [y, m, d] = a.start.slice(0, 10).split('-'); g.fillText(`${d}.${m}`, 0, -4); g.fillText(y, 0, 26); g.restore()
  } },
  news: { w: 820, h: 1000, tilt: -2, foot: false, paint(g, s, a, base) {
    const way = hasWay(a), [n, u] = big(a), st = new Map(statsOf(a, STATS.map(x => x[0]), s.ceil)); g.save(); shade(g, 44, 18, 0.42); g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, 820, 1000); g.restore(); g.fillStyle = '#1d1a16'; g.textAlign = 'center'; g.font = `700 84px ${SERIF}`; g.fillText('The Daily Run', 410, 104, 740)
    g.fillRect(40, 126, 740, 3); g.fillRect(40, 172, 740, 3); g.font = `400 23px ${SERIF}`; g.textAlign = 'left'; g.fillText(s.date, 44, 157); g.textAlign = 'right'; g.fillText(`Started at ${a.start.slice(11, 16)}`, 776, 157); g.textAlign = 'center'
    const head = way ? `${n} ${u} done in ${clock(a.sec)}` : `${titled(s, a)}, ${clock(a.sec)}`; let z = 74; do g.font = `700 ${z}px ${SERIF}`; while (g.measureText(head).width > 740 && (z -= 2) > 30); g.fillText(head, 410, 252, 740); g.save(); g.beginPath(); g.rect(40, 284, 740, 430); g.clip(); pic(g, base, 40, 284, 740, 430, s); g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(40, 284, 740, 430); g.restore()
    const p = shapeOf(s, a); if (p) { g.save(); shine(g, 'rgb(0 0 0 / .6)', 12); g.translate(255, 344); trace(g, p, 310); g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke(); g.restore() }
    g.textAlign = 'left'; g.font = `italic 400 24px ${SERIF}`; g.fillText(fit(g, titled(s, a), 740), 42, 748); g.fillRect(40, 766, 740, 2)
    const say: string[] = [], pc = st.get('Pace') ?? st.get('Speed'); if (pc) say.push(`The average ${st.has('Pace') ? 'pace' : 'speed'} was ${pc}.`); if (a.hr) say.push(`The heart beat ${a.hr} times a minute${a.maxHr ? `, with a high of ${a.maxHr}` : ''}.`); if (st.has('Elev. gain')) say.push(`The route climbed ${st.get('Elev. gain')}.`); if (st.has('Calories')) say.push(`It used ${st.get('Calories')} calories.`); if (st.has('Cadence')) say.push(`Feet touched the ground ${a.cad} times a minute.`); const b = split(a, s.ceil); if (b) say.push(`${Math.round((b.below + b.band) / 60)} minutes were spent at a heart rate of ${s.ceil} or less.`)
    g.font = `400 26px ${SERIF}`; const rows: string[] = []; let cur = ''; for (const wd of say.join(' ').split(' ')) { if (g.measureText(`${cur} ${wd}`).width > 346) { rows.push(cur); cur = wd } else cur = cur ? `${cur} ${wd}` : wd } rows.push(cur); const half = Math.ceil(rows.length / 2); rows.slice(0, 12).forEach((t, i) => g.fillText(t, i < half ? 42 : 432, 806 + (i % half) * 33)); g.fillRect(409, 784, 2, Math.min(6, half) * 33 - 4)
  } },
  receipt: { w: 520, h: 960, tilt: 3, foot: false, paint(g, s, a) {
    const st = statsOf(a, STATS.map(x => x[0]), s.ceil), [n, u] = big(a), xs = st.filter(([k]) => k !== (hasWay(a) ? 'Distance' : 'Time')), H = 560 + xs.length * 46, y0 = (960 - H) / 2; g.translate(0, y0); g.save(); shade(g, 40, 16, 0.42); g.fillStyle = '#fbfbf8'; g.beginPath(); for (let x = 0; x <= 520; x += 20) g.lineTo(x, (x / 20) % 2 ? 0 : 14); for (let x = 520; x >= 0; x -= 20) g.lineTo(x, (x / 20) % 2 ? H : H - 14); g.closePath(); g.fill(); g.restore()
    const f = (z: number, b = 400) => { g.font = `${b} ${z}px ${MONO}` }, cut = (y: number) => { g.setLineDash([9, 8]); g.strokeStyle = '#6c717b'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, y); g.lineTo(480, y); g.stroke(); g.setLineDash([]) }
    g.fillStyle = '#1b1e25'; icon(g, s.icons[a.sport], 226, 44, 68); g.textAlign = 'center'; f(32, 700); g.fillText(fit(g, titled(s, a), 440), 260, 160); f(23); g.fillText(`${s.date}, ${a.start.slice(11, 16)}`, 260, 198, 440); cut(226); xs.forEach(([k, v], i) => { const y = 270 + i * 46; f(26); g.textAlign = 'left'; g.fillText(k, 42, y); g.textAlign = 'right'; g.fillText(v, 478, y) })
    const y = 256 + xs.length * 46; cut(y); g.textAlign = 'left'; f(34, 700); g.fillText('Total', 42, y + 72); g.textAlign = 'right'; f(62, 700); g.fillText(`${n}${u && ' ' + u}`, 478, y + 78, 330); cut(y + 110); bars(g, a, 60, y + 136, 400, 74); g.textAlign = 'center'; f(23); g.fillText('Thank you, legs', 260, y + 250)
  } },
  comic: { w: 940, h: 760, tilt: 0, foot: false, paint(g, s, a) {
    const [n, u] = big(a), st = others(s, a).slice(0, 3), X = 440, Y = 420; const burst = (k: number, c: string) => { g.fillStyle = c; const p: number[] = []; for (let i = 0; i < 32; i++) { const r = (i % 2 ? 0.74 : 1 - ((i * 7) % 5) * 0.03) * k, t = (i / 32) * TAU + 0.05; p.push(X + Math.cos(t) * 430 * r, Y + Math.sin(t) * 320 * r) } poly(g, p); g.fill(); g.strokeStyle = '#14161c'; g.lineWidth = 9; g.lineJoin = 'round'; g.stroke() }
    g.save(); g.translate(14, 16); burst(1, '#14161c'); g.restore(); burst(1, '#ff4b4b'); burst(0.84, '#ffd93b'); g.save(); g.beginPath(); g.ellipse(X, Y, 290, 200, 0, 0, TAU); g.clip(); g.fillStyle = 'rgb(255 120 40 / .5)'; for (let y = Y; y < Y + 210; y += 20) for (let x = X - 300; x < X + 300; x += 20) { g.beginPath(); g.arc(x + ((y / 20) % 2) * 10, y, Math.max(0, (y - Y) / 26), 0, TAU); g.fill() } g.restore()
    g.save(); g.translate(X, Y); g.rotate(-0.09); g.textAlign = 'center'; g.lineJoin = 'round'; const t = `${n}${u}!`; let z = 178; do g.font = font(900, z, true); while (g.measureText(t).width > 560 && (z -= 4) > 60); g.strokeStyle = '#14161c'; g.lineWidth = 26; g.strokeText(t, 0, 54); g.fillStyle = '#fff'; g.fillText(t, 0, 54); g.restore()
    g.save(); g.fillStyle = '#fff'; g.strokeStyle = '#14161c'; g.lineWidth = 7; g.beginPath(); g.roundRect(330, 14, 590, 150, 70); g.fill(); g.stroke(); poly(g, [560, 158, 650, 158, 540, 226]); g.fill(); g.beginPath(); g.moveTo(560, 162); g.lineTo(540, 226); g.lineTo(650, 162); g.stroke(); g.fillRect(562, 150, 86, 16); g.fillStyle = '#14161c'; g.textAlign = 'center'; line(g, titled(s, a), 625, s.look.date ? 86 : 104, 520, 850, 46, true); if (s.look.date) { g.font = font(650, 27); g.fillText(s.date, 625, 130) } g.restore()
    st.forEach(([k, v], i) => { const x = 90 + i * 268; g.fillStyle = '#fff'; g.strokeStyle = '#14161c'; g.lineWidth = 7; g.beginPath(); g.rect(x, 640 + (i % 2) * 14, 244, 92); g.fill(); g.stroke(); g.fillStyle = '#14161c'; g.textAlign = 'center'; g.font = font(850, 38, true); g.fillText(v, x + 122, 686 + (i % 2) * 14, 220); g.font = font(650, 23); g.fillText(k, x + 122, 716 + (i % 2) * 14) })
  } },
  board: { w: 920, h: 640, tilt: 0, foot: false, paint(g, s, a) {
    const [n, u] = big(a), st = others(s, a).slice(0, 3); g.save(); shade(g, 44, 18, 0.5); g.fillStyle = lin(g, 0, 0, 0, 640, ['#3a4150', '#1b1f28']); g.beginPath(); g.roundRect(0, 0, 920, 640, 28); g.fill(); g.restore(); g.fillStyle = '#07090d'; g.beginPath(); g.roundRect(24, 24, 872, 592, 14); g.fill(); g.fillStyle = '#12161e'; for (let y = 36; y < 610; y += 11) for (let x = 36; x < 890; x += 11) { g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill() }
    g.save(); shine(g, '#ffb020', 9); g.font = font(700, 26); bulbs(g, titled(s, a).slice(0, 34), 50, 58, 820, 14, '#ffb62e', 5.2); g.restore(); g.save(); shine(g, '#ff4b3a', 12); bulbs(g, `${n}${u && ' ' + u}`, 50, 176, 820, 20, '#ff5a45', 10.5); g.restore(); const col = 820 / Math.max(1, st.length)
    st.forEach(([k, v], i) => { g.save(); shine(g, '#46e08a', 8); bulbs(g, v.replace(/ ?(bpm|\/km|km\/h)$/, ''), 58 + col * i, 452, col - 20, 13, '#58ec9a', 5.4); g.restore(); g.fillStyle = '#e9edf4'; g.textAlign = 'center'; g.font = font(650, 25); g.fillText(k + (v.endsWith('/km') ? ' per km' : ''), 48 + col * (i + 0.5), 580) })
  } },
  dogtag: { w: 900, h: 700, tilt: -5, foot: false, paint(g, s, a) { // two steel tags on a ball chain
    const [n, u] = big(a), st = others(s, a).slice(0, 3); const tag = (x: number, y: number, turn: number, front: boolean) => { g.save(); g.translate(x, y); g.rotate(turn); g.save(); shade(g, 34, 14, 0.5); const e = (d: number) => { g.beginPath(); g.roundRect(-370 + d, -205 + d, 740 - 2 * d, 410 - 2 * d, 150 - d); g.moveTo(-279, 0); g.arc(-300, 0, 21, 0, TAU, true) }; e(0); g.fillStyle = lin(g, -370, -205, 370, 205, front ? ['#f3f5f7', '#b4bbc3', '#e6e9ec', '#989fa9'] : ['#b9bfc7', '#858d97', '#a8afb8']); g.fill('evenodd'); g.restore(); e(15); g.strokeStyle = 'rgb(70 78 90 / .55)'; g.lineWidth = 4; g.stroke()
      if (front) { const cut = (t: string, tx: number, ty: number, max: number, z: number, wt = 750) => { g.fillStyle = 'rgb(255 255 255 / .9)'; line(g, t, tx + 1.5, ty + 2.5, max, wt, z); g.fillStyle = '#343b46'; line(g, t, tx, ty, max, wt, z) }; g.textAlign = 'left'; cut(titled(s, a), -236, -112, 500, 40); cut(`${n}${u && ' ' + u}`, -240, 24, 560, 132, 850); st.forEach(([, v], i) => cut(v, -236 + i * 190, 88, 174, 38)); if (s.look.date) cut(`${s.date}, ${a.start.slice(11, 16)}`, -236, 146, 480, 31, 650) } g.restore() }
    const bead = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number) => { for (let i = 0; i <= 26; i++) { const t = i / 26, q = 1 - t, x = q * q * x1 + 2 * q * t * cx + t * t * x2, y = q * q * y1 + 2 * q * t * cy + t * t * y2; disc(g, x, y, 8.5, lin(g, x - 8, y - 8, x + 8, y + 8, ['#fff', '#7b838e'])) } }
    tag(480, 330, 0.16, false); tag(450, 440, 0, true); bead(148, 440, 0, 260, 90, 10); bead(150, 440, 170, 250, 230, 0)
  } },
  neon: { w: 920, h: 760, tilt: 0, foot: false, paint(g, s, a) {
    const [n, u] = big(a), p = shapeOf(s, a), tube = (c: string, wide: number, draw: () => void) => { g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; for (const [b, w0] of [[60, 1.3], [22, 1]]) { shine(g, c, b); g.strokeStyle = c; g.lineWidth = wide * w0; draw() } g.shadowColor = 'transparent'; g.strokeStyle = '#fff'; g.lineWidth = wide * 0.42; draw(); g.restore() }
    g.fillStyle = 'rgb(14 9 26 / .74)'; g.beginPath(); g.roundRect(0, 0, 920, 760, 44); g.fill(); tube('#ff3d9a', 9, () => { g.beginPath(); g.roundRect(26, 26, 868, 708, 34); g.stroke() })
    if (p) tube('#38d8ff', 11, () => { g.save(); g.translate(300, 66); trace(g, p, 320); g.restore(); g.stroke() }); else { g.save(); shine(g, '#38d8ff', 40); g.fillStyle = '#bff3ff'; icon(g, s.icons[a.sport], 350, 110, 220); g.restore() }
    const t = `${n}${u && ' ' + u}`; let z = 168; do g.font = font(700, z); while (g.measureText(t).width > 760 && (z -= 4) > 60); g.textAlign = 'center'; tube('#ff3d9a', 9, () => g.strokeText(t, 460, 536)); g.save(); shine(g, '#ffd23d', 26); g.fillStyle = '#fff2b8'; line(g, titled(s, a), 460, 606, 780, 700, 48, true); g.restore(); g.fillStyle = '#fff'; g.font = font(600, 32); g.fillText(fit(g, others(s, a).slice(0, 3).map(x => x[1]).join('   ') , 780), 460, 660); if (s.look.date) { g.font = font(550, 25); g.fillText(s.date, 460, 700) }
  } },
}
export const isArt = (k: string): k is Art => k in PIECES
export const pieceOf = (k: Art): Piece => PIECES[k]
/** Objects that need heart rate or a distance to say anything. */
export function artOk(k: Art, s: Pick<Scene, 'tracks' | 'ceil'>, a: Activity) {
  if (k === 'ring') { const b = split(a, s.ceil); return !!b && b.below + b.band + b.above > 60 }
  if (k === 'splits') return PACED.has(a.sport) && a.sport !== 'ride' && splitsOf(s.tracks.get(a.id)).length > 1
  return true
}
