/** Small drawing helpers shared by the day picture, its backgrounds, effects and styles. */
export type G = CanvasRenderingContext2D
export const TAU = Math.PI * 2
export const FONT = '"Urbanist Variable", system-ui, sans-serif'
export const font = (weight: number, size: number, italic = false) => `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`
export function fit(g: G, text: string, max: number) {
  if (g.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1)
  return t.trimEnd() + '…'
}
/** One line of text that gets smaller before it is cut. Returns the size used. */
export function line(g: G, text: string, x: number, y: number, max: number, weight: number, size: number, italic = false, least = 0.55) {
  g.font = font(weight, size, italic); const k = Math.max(least, Math.min(1, max / g.measureText(text).width)), used = size * k
  g.font = font(weight, used, italic); g.fillText(k === least ? fit(g, text, max) : text, x, y); return used
}
export function icon(g: G, paths: string[] | undefined, x: number, y: number, size: number) {
  if (!paths) return
  g.save(); g.translate(x, y); g.scale(size / 256, size / 256); for (const d of paths) g.fill(new Path2D(d)); g.restore()
}
export function slope(g: G, x1: number, y1: number, x2: number, y2: number, ...c: [number, string][]) { const s = g.createLinearGradient(x1, y1, x2, y2); c.forEach(([at, color]) => s.addColorStop(at, color)); return s }
export const lin = (g: G, x1: number, y1: number, x2: number, y2: number, c: string[]) => slope(g, x1, y1, x2, y2, ...c.map((v, i): [number, string] => [i / Math.max(1, c.length - 1), v]))
/** `color` ends in "/ alpha)", and fades to nothing at the rim. */
export function glow(g: G, x: number, y: number, r: number, color: string) { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, color); s.addColorStop(1, color.replace(/\/ [\d.]+\)/, '/ 0)')); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2) }
export const disc = (g: G, x: number, y: number, r: number, color: string | CanvasGradient) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill() }
/** Fixed seed: the same picture every time. */
export const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
export function poly(g: G, p: number[]) { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath() }
/** A shadow that keeps its look when the picture is drawn small. */
export function shade(g: G, blur: number, y: number, alpha: number) { const t = g.getTransform(), k = Math.hypot(t.a, t.b); g.shadowColor = `rgb(0 0 0 / ${alpha})`; g.shadowBlur = blur * k; g.shadowOffsetX = 0; g.shadowOffsetY = y * k }
export function shine(g: G, color: string, blur: number) { const t = g.getTransform(); g.shadowColor = color; g.shadowBlur = blur * Math.hypot(t.a, t.b); g.shadowOffsetX = 0; g.shadowOffsetY = 0 }
/** A route outline inside a square. Returns its start and end. */
export function trace(g: G, shape: number[], size: number) {
  const mx = Math.max(...shape.filter((_, i) => i % 2 === 0)), my = Math.max(...shape.filter((_, i) => i % 2 === 1)), k = size / 1000, ox = ((1000 - mx) / 2) * k, oy = ((1000 - my) / 2) * k
  g.beginPath(); for (let i = 0; i < shape.length; i += 2) g.lineTo(ox + shape[i] * k, oy + shape[i + 1] * k)
  g.lineJoin = 'round'; g.lineCap = 'round'
  return [[ox + shape[0] * k, oy + shape[1] * k], [ox + shape.at(-2)! * k, oy + shape.at(-1)! * k]]
}
export function hill(g: G, w: number, h: number, y: number, amp: number, k: number, shift: number, color: string | CanvasGradient) {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 12; x += 12) g.lineTo(x, y + amp * Math.sin(x / k + shift) + amp * 0.4 * Math.sin(x / (k * 0.37) + shift * 2)); g.lineTo(w + 12, h); g.fill()
}
export function stars(g: G, w: number, h: number, n: number) { g.fillStyle = '#fff'; for (let i = 0; i < n; i++) { g.globalAlpha = 0.25 + ((i * 37) % 60) / 100; g.beginPath(); g.arc((i * 211) % w, (i * 97) % h, 1.5 + (i % 3), 0, TAU); g.fill() } g.globalAlpha = 1 }
/** Six-armed snowflake. */
export function flake(g: G, x: number, y: number, r: number, turn = 0) {
  g.save(); g.translate(x, y); g.rotate(turn); g.lineCap = 'round'; g.beginPath()
  for (let i = 0; i < 6; i++) { g.moveTo(0, 0); g.lineTo(0, -r); for (const [at, len] of [[0.45, 0.3], [0.7, 0.22]]) { g.moveTo(-r * len, -r * (at + len)); g.lineTo(0, -r * at); g.lineTo(r * len, -r * (at + len)) } g.stroke(); g.beginPath(); g.rotate(Math.PI / 3) }
  g.restore()
}
/** Pines standing on a line, with snow on them if asked. */
export function pines(g: G, w: number, y: number, tall: number, step: number, color: string, seed: number, snow?: string) {
  const r = dice(seed)
  for (let x = -step; x < w + step; x += step * (0.7 + r() * 0.6)) { const t = tall * (0.6 + r() * 0.6), b = t * 0.26, yy = y + 14 * Math.sin(x / 130 + seed)
    for (let i = 0; i < 3; i++) { const top = yy - t + i * t * 0.24, low = top + t * 0.46, q = b * (0.55 + i * 0.24); g.fillStyle = color; poly(g, [x, top, x + q, low, x - q, low]); g.fill(); if (snow) { g.fillStyle = snow; poly(g, [x, top, x + q * 0.62, top + t * 0.28, x + q * 0.2, top + t * 0.22, x - q * 0.1, top + t * 0.3, x - q * 0.62, top + t * 0.28]); g.fill() } }
    g.fillStyle = color; g.fillRect(x - 5, yy - 10, 10, 30) }
}
