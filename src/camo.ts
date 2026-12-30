import { dice, disc, glow, lin, poly, TAU, type G } from './pen.ts'

/** Army backgrounds. The camouflage is grown from smooth noise, so it has no repeat and no picture file. */
export type Army = 'camo' | 'camosand' | 'camosnow' | 'camonavy' | 'camonight' | 'digital' | 'digisand' | 'canvas' | 'radar'
export const ARMY: [Army, string][] = [['camo', 'Jungle camo'], ['camosand', 'Desert camo'], ['camosnow', 'Snow camo'], ['camonavy', 'Navy camo'], ['camonight', 'Night camo'], ['digital', 'Digital camo'], ['digisand', 'Digital desert'], ['canvas', 'Army canvas'], ['radar', 'Radar']]

type C = [number, number, number]
const COLORS: Record<string, [C, C, C, C]> = {
  camo: [[112, 122, 74], [62, 84, 48], [94, 70, 46], [28, 32, 26]], camosand: [[214, 190, 146], [186, 152, 104], [146, 108, 70], [232, 216, 182]], camosnow: [[232, 237, 241], [190, 202, 212], [138, 152, 166], [250, 252, 253]],
  camonavy: [[74, 104, 140], [38, 62, 98], [122, 146, 170], [18, 30, 52]], camonight: [[58, 62, 68], [36, 39, 44], [82, 86, 92], [18, 20, 23]], digital: [[128, 136, 96], [78, 98, 64], [100, 80, 56], [36, 42, 34]], digisand: [[216, 196, 156], [184, 156, 114], [148, 116, 82], [236, 222, 194]],
}
function noise(seed: number) {
  const r = dice(seed), N = 64, t = Float32Array.from({ length: N * N }, () => r()), at = (x: number, y: number) => t[(y & 63) * N + (x & 63)], s = (v: number) => v * v * (3 - 2 * v)
  return (x: number, y: number) => { const X = Math.floor(x), Y = Math.floor(y), u = s(x - X), v = s(y - Y), a = at(X, Y), b = at(X + 1, Y), c = at(X, Y + 1), d = at(X + 1, Y + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }
}
function camo(g: G, w: number, h: number, colors: [C, C, C, C], cell: number, seed: number) {
  const m = g.getTransform(), k = cell ? 1 / cell : Math.hypot(m.a, m.b) / 1.4, W = Math.max(1, Math.ceil(w * k)), H = Math.max(1, Math.ceil(h * k)), c = document.createElement('canvas'), t = c.getContext('2d')!, im = t.createImageData(W, H)
  const bend = noise(3 + seed), layers = [[noise(11 + seed), 0.53], [noise(29 + seed), 0.6], [noise(47 + seed), 0.66]] as const, soft = cell ? 0.0001 : 0.004 / Math.min(1, k)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i / k, y = j / k, q = bend(x / 90, y / 90) * 95, z = bend(x / 90 + 20, y / 90 + 9) * 70; let [r, e, b] = colors[0]
    layers.forEach(([n, cut], l) => { const v = n((x + q) / 190 + l * 7, (y + z) / 105 + l * 5) * 0.8 + n((x + q) / 62, (y + z) / 44) * 0.2, a = Math.min(1, Math.max(0, (v - cut) / soft + 0.5)), o = colors[l + 1]; r += (o[0] - r) * a; e += (o[1] - e) * a; b += (o[2] - b) * a })
    const p = (j * W + i) * 4; im.data[p] = r; im.data[p + 1] = e; im.data[p + 2] = b; im.data[p + 3] = 255
  }
  c.width = W; c.height = H; t.putImageData(im, 0, 0); g.imageSmoothingEnabled = !cell; g.drawImage(c, 0, 0, cell ? W * cell : w, cell ? H * cell : h); g.imageSmoothingEnabled = true
}
const star = (g: G, x: number, y: number, r: number) => { poly(g, Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * TAU) / 10, q = i % 2 ? r * 0.4 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)] }).flat()); g.fill() }

export function paintArmy(g: G, w: number, h: number, back: Army) {
  const r = dice(31), S = Math.min(w, h), all = (f: string | CanvasGradient) => { g.fillStyle = f; g.fillRect(0, 0, w, h) }
  if (back === 'canvas') { // olive tent cloth with a worn painted star
    all(lin(g, 0, 0, w, h, ['#6d7048', '#4c5033'])); g.lineWidth = 2; for (let x = 0; x < w; x += 7) { g.strokeStyle = `rgb(0 0 0 / ${0.05 + r() * 0.1})`; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() } for (let y = 0; y < h; y += 7) { g.strokeStyle = `rgb(255 255 230 / ${0.03 + r() * 0.07})`; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
    const x = w / 2, y = h * 0.38, q = S * 0.25; g.strokeStyle = 'rgb(236 232 208 / .82)'; g.lineWidth = S * 0.02; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x, y, q * 1.2, i * TAU / 4 + 0.1, (i + 1) * TAU / 4 - 0.1); g.stroke() } g.fillStyle = 'rgb(236 232 208 / .82)'; star(g, x, y, q)
    for (let i = 0; i < 420; i++) { const a = r() * TAU, d = Math.sqrt(r()) * q * 1.3; g.globalAlpha = 0.75; disc(g, x + d * Math.cos(a), y + d * Math.sin(a), 1 + r() ** 4 * 11, '#5c6040') } g.globalAlpha = 1
    g.strokeStyle = '#c9c190'; g.lineWidth = 5; g.lineCap = 'round'; g.setLineDash([20, 14]); g.strokeRect(32, 32, w - 64, h - 64); g.setLineDash([]); return
  }
  if (back === 'radar') {
    all('#04140c'); const x = w / 2, y = h * 0.42, R = Math.hypot(w, h) * 0.62; glow(g, x, y, R, 'rgb(30 150 80 / .5)')
    for (let i = 0; i < 46; i++) { g.fillStyle = `rgb(90 255 150 / ${0.012 * (46 - i) * 0.75})`; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, -0.9 - (i + 1) * 0.024, -0.9 - i * 0.024); g.fill() }
    g.strokeStyle = 'rgb(110 255 160 / .42)'; g.lineWidth = 2.5; for (let i = 1; i < 8; i++) { g.beginPath(); g.arc(x, y, S * 0.115 * i, 0, TAU); g.stroke() } g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.moveTo(x, 0); g.lineTo(x, h); g.stroke()
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, q = S * 0.46, l = i % 6 ? 12 : 26; g.beginPath(); g.moveTo(x + q * Math.cos(a), y + q * Math.sin(a)); g.lineTo(x + (q - l) * Math.cos(a), y + (q - l) * Math.sin(a)); g.stroke() } g.strokeStyle = '#a9ffc8'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R * Math.cos(-0.9), y + R * Math.sin(-0.9)); g.stroke()
    for (const [a, d] of [[-1.2, 0.3], [-1.6, 0.2], [2.5, 0.36], [0.5, 0.27], [-2.6, 0.4]]) { const X = x + S * d * Math.cos(a), Y = y + S * d * Math.sin(a); glow(g, X, Y, 42, 'rgb(150 255 185 / .8)'); disc(g, X, Y, 8, '#e4ffee') } return
  }
  camo(g, w, h, COLORS[back], back === 'digital' || back === 'digisand' ? 18 : 0, ARMY.findIndex(x => x[0] === back) * 1009)
}
