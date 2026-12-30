import { dice, disc, flake, glow, hill, lin, pines, poly, stars, TAU, trace, type G } from './pen.ts'

/** The second set of drawn backgrounds: weather, more places, more patterns. */
export type More = 'rain' | 'snow' | 'ice' | 'storm' | 'mist' | 'rainbow' | 'road' | 'beach' | 'blossom' | 'autumn' | 'fields' | 'lake' | 'galaxy' | 'balloons' | 'fireworks' | 'bokeh' | 'mesh' | 'paper' | 'crystal' | 'mandala' | 'retro' | 'plan' | 'tiles' | 'stripes' | 'pitch'

function tree(g: G, x: number, y: number, k: number, trunk: string, leaves: string[], seed: number) {
  const r = dice(seed); g.strokeStyle = trunk; g.lineCap = 'round'
  const tips: number[][] = [], grow = (px: number, py: number, a: number, len: number, wide: number) => { const qx = px + Math.cos(a) * len, qy = py + Math.sin(a) * len; g.lineWidth = wide; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); if (wide < 7 * k) { tips.push([qx, qy]); return } grow(qx, qy, a - 0.35 - r() * 0.3, len * 0.76, wide * 0.62); grow(qx, qy, a + 0.3 + r() * 0.3, len * 0.76, wide * 0.62) }
  grow(x, y, -Math.PI / 2 + (r() - 0.5) * 0.2, 150 * k, 34 * k)
  for (const [tx, ty] of tips) for (let i = 0; i < 9; i++) { g.globalAlpha = 0.85; disc(g, tx + (r() - 0.5) * 150 * k, ty + (r() - 0.5) * 120 * k, (14 + r() * 26) * k, leaves[Math.floor(r() * leaves.length)]) } g.globalAlpha = 1
}
const streaks = (g: G, w: number, h: number, n: number, len: number, alpha: number, seed: number) => { const r = dice(seed); g.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = r() * (w + 200), y = r() * h, l = len * (0.5 + r()); g.strokeStyle = `rgb(215 230 250 / ${alpha * (0.35 + r() * 0.65)})`; g.lineWidth = 1.5 + r() * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.22, y + l); g.stroke() } }
function bolt(g: G, x: number, y: number, to: number, seed: number, wide: number) { const r = dice(seed); g.beginPath(); g.moveTo(x, y); while (y < to) { y += 26 + r() * 44; x += (r() - 0.5) * 90; g.lineTo(x, y); if (r() > 0.72 && wide > 4) { g.lineWidth = wide; g.stroke(); g.save(); bolt(g, x, y, y + (to - y) * 0.4, seed + Math.round(y), wide * 0.4); g.restore(); g.beginPath(); g.moveTo(x, y) } } g.lineWidth = wide; g.stroke() }

export function paintMore(g: G, w: number, h: number, back: More, o: { shape?: number[] | null; hr?: number[] }) {
  const r = dice(11), all = (f: string | CanvasGradient) => { g.fillStyle = f; g.fillRect(0, 0, w, h) }, R = Math.hypot(w, h), S = Math.min(w, h)
  switch (back) {
    case 'rain': { // a wet window with street lights behind it
      all(lin(g, 0, 0, 0, h, ['#16202f', '#2c3f58', '#1a2433'])); const c = ['255 190 110', '255 120 100', '120 190 255', '255 225 160', '110 230 200']
      for (let i = 0; i < 34; i++) { const x = r() * w, y = h * (0.35 + r() * 0.45), q = 26 + r() * 62, k = c[i % 5]; g.fillStyle = `rgb(${k} / ${0.16 + r() * 0.3})`; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); g.fillStyle = `rgb(${k} / .07)`; g.fillRect(x - q * 0.5, y, q, h - y) }
      streaks(g, w, h, 170, 120, 0.4, 5)
      for (let i = 0; i < 130; i++) { const x = r() * w, y = r() * h, q = 4 + r() ** 3 * 22; g.fillStyle = lin(g, x, y - q, x, y + q, ['rgb(10 18 30 / .55)', 'rgb(210 228 250 / .6)']); g.beginPath(); g.ellipse(x, y, q * 0.86, q, 0, 0, TAU); g.fill(); g.fillStyle = 'rgb(255 255 255 / .75)'; g.beginPath(); g.arc(x - q * 0.3, y - q * 0.35, q * 0.17, 0, TAU); g.fill(); if (q > 15) { g.fillStyle = 'rgb(200 220 245 / .14)'; g.fillRect(x - q * 0.35, y - 150, q * 0.7, 150) } } break
    }
    case 'snow': {
      all(lin(g, 0, 0, 0, h, ['#6d86b4', '#b9c9e4', '#eef3fb'])); disc(g, w * 0.76, h * 0.2, 62, '#fdf6e4'); hill(g, w, h, h * 0.55, 40, 240, 1, '#c5d3ea'); pines(g, w, h * 0.66, 200, 78, '#5f7ba3', 3, '#e9f0fa'); hill(g, w, h, h * 0.68, 26, 300, 2, '#dbe5f4'); pines(g, w, h * 0.82, 330, 150, '#2d4668', 8, '#f7faff'); hill(g, w, h, h * 0.84, 30, 330, 4, '#8ea6ca')
      for (let i = 0; i < 260; i++) { g.globalAlpha = 0.45 + r() * 0.55; disc(g, r() * w, r() * h, 2 + r() ** 3 * 11, '#fff') } g.globalAlpha = 1; break
    }
    case 'ice': { // frozen lake seen from above
      all(lin(g, 0, 0, w, h, ['#bfe6f5', '#5fb0d6', '#1d5f93'])); for (let i = 0; i < 16; i++) glow(g, r() * w, r() * h, 120 + r() * 260, `rgb(${r() > 0.5 ? '235 250 255' : '30 110 165'} / ${0.12 + r() * 0.2})`)
      const crack = (x: number, y: number, a: number, len: number, wide: number) => { g.beginPath(); g.moveTo(x, y); while (len > 0) { const d = 24 + r() * 50; a += (r() - 0.5) * 0.75; x += Math.cos(a) * d; y += Math.sin(a) * d; len -= d; g.lineTo(x, y); if (wide > 2 && r() > 0.66) { g.lineWidth = wide; g.stroke(); crack(x, y, a + (r() > 0.5 ? 0.9 : -0.9), len * 0.55, wide * 0.5); g.beginPath(); g.moveTo(x, y) } } g.lineWidth = wide; g.stroke() }
      g.lineJoin = 'round'; g.strokeStyle = 'rgb(255 255 255 / .78)'; for (const [x, y, a] of [[0, 0.2, 0.3], [1, 0.12, 2.6], [0.45, 0, 1.4], [0, 0.72, -0.35], [1, 0.7, 3.5]]) crack(x * w, y * h, a, R * 0.62, 7)
      g.strokeStyle = 'rgb(255 255 255 / .85)'; for (const [x, y, q] of [[0.17, 0.24, 92], [0.78, 0.36, 128], [0.36, 0.56, 66], [0.9, 0.84, 84], [0.12, 0.86, 74]]) { g.lineWidth = q / 18; flake(g, x * w, y * h, q, x * 3) }
      for (let i = 0; i < 150; i++) { g.globalAlpha = 0.25 + r() * 0.5; disc(g, r() * w, r() * h, 1.5 + r() * 4, '#fff') } g.globalAlpha = 1; break
    }
    case 'storm': {
      all(lin(g, 0, 0, 0, h, ['#141629', '#3b3560', '#6f5a86', '#2a2540'])); glow(g, w * 0.66, h * 0.25, S * 0.6, 'rgb(210 190 255 / .55)'); g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.shadowColor = '#b9a4ff'; g.shadowBlur = 24; bolt(g, w * 0.66, h * 0.16, h * 0.68, 21, 10); bolt(g, w * 0.2, h * 0.18, h * 0.66, 5, 5); g.shadowBlur = 0
      for (let i = 0; i < 60; i++) { const y = r() * h * 0.2; g.globalAlpha = 0.6; disc(g, r() * w, y, 60 + r() * 100, ['#1d1c34', '#2a2748', '#383258'][i % 3]) } g.globalAlpha = 1; hill(g, w, h, h * 0.7, 40, 210, 2, '#1c1a30'); hill(g, w, h, h * 0.82, 28, 280, 5, '#100f1e'); streaks(g, w, h, 150, 110, 0.35, 9); break
    }
    case 'mist': {
      all(lin(g, 0, 0, 0, h, ['#dfe7ea', '#b9c9cd', '#7e979b'])); disc(g, w * 0.3, h * 0.24, 80, 'rgb(255 255 255 / .8)')
      for (const [y, t, c, s] of [[0.5, 210, '#a9bcc0', 2], [0.63, 260, '#7f999d', 6], [0.77, 330, '#4e6b70', 4], [0.95, 420, '#223d42', 9]] as const) { pines(g, w, h * y, t, t * 0.36, c, s); g.fillStyle = c; g.fillRect(0, h * y, w, h); g.fillStyle = lin(g, 0, h * y - t * 0.6, 0, h * y + 60, ['rgb(226 235 237 / 0)', 'rgb(226 235 237 / .62)', 'rgb(226 235 237 / 0)']); g.fillRect(0, h * y - t * 0.6, w, t * 0.6 + 60) } break
    }
    case 'rainbow': {
      all(lin(g, 0, 0, 0, h, ['#5fa8e6', '#a9d6f7', '#e8f5fb'])); const cx = w * 0.5, cy = h * 0.78, q = Math.min(w * 0.46, h * 0.62); ['#f2606a', '#f89a4b', '#fbd755', '#6cc77a', '#4fa3e8', '#7b6be0'].forEach((c, i) => { g.strokeStyle = c; g.globalAlpha = 0.75; g.lineWidth = 27; g.beginPath(); g.arc(cx, cy, q - i * 26, Math.PI, TAU); g.stroke() }); g.globalAlpha = 1
      for (const [x, y, k] of [[0.16, 0.2, 1], [0.76, 0.13, 0.8], [0.05, 0.68, 1.4], [0.95, 0.68, 1.4]]) for (const [a, b, c] of [[-60, 8, 46], [0, -16, 66], [62, 6, 50], [16, 22, 52]]) { g.globalAlpha = 0.94; disc(g, x * w + a * k, y * h + b * k, c * k, '#fff') } g.globalAlpha = 1; hill(g, w, h, h * 0.76, 26, 260, 1, '#7cc46f'); hill(g, w, h, h * 0.86, 24, 320, 3, '#3f8d55'); break
    }
    case 'road': { // the road ahead
      const y = h * 0.5, x = w / 2; all(lin(g, 0, 0, 0, y * 1.1, ['#2c2a5e', '#a34d7c', '#ff9f6e', '#ffe0a8'])); glow(g, x, y, S * 0.5, 'rgb(255 235 180 / .8)'); disc(g, x, y - 14, 92, '#fff0c4')
      hill(g, w, h, y + 4, 22, 130, 1, '#6c4470'); g.fillStyle = lin(g, 0, y, 0, h, ['#7a4a55', '#3c3348', '#201d30']); g.fillRect(0, y + 14, w, h); const at = (t: number) => y + 14 + (h - y) * t
      g.fillStyle = lin(g, 0, y, 0, h, ['#5d4a62', '#2c2b3a']); poly(g, [x - 12, at(0), x + 12, at(0), x + w * 0.62, h, x - w * 0.62, h]); g.fill(); g.fillStyle = '#ffe9b8'; for (const q of [-1, 1]) { poly(g, [x + q * 10, at(0), x + q * 12, at(0), x + q * w * 0.57, h, x + q * w * 0.545, h]); g.fill() }
      for (let i = 0; i < 9; i++) { const a = (i / 9) ** 2, b = ((i + 0.5) / 9) ** 2, u = 1 + a * 13, v = 1 + b * 13; poly(g, [x - u, at(a), x + u, at(a), x + v, at(b), x - v, at(b)]); g.fill() }
      for (let i = 9; i > 0; i--) { const t = (1 - i / 10) ** 1.7, q = 36 + t * 540, xx = 40 + t * w * 0.72, yy = at(t * 0.7); for (const d of [-1, 1]) { g.fillStyle = '#231c33'; g.fillRect(x + d * xx - 3 - t * 9, yy - q * 0.5, 6 + t * 18, q * 0.5); g.beginPath(); g.ellipse(x + d * xx, yy - q * 0.72, q * 0.24, q * 0.4, 0, 0, TAU); g.fill() } } break
    }
    case 'beach': {
      const y = h * 0.44; all(lin(g, 0, 0, 0, y, ['#36b3e6', '#9fe0f5'])); disc(g, w * 0.72, h * 0.16, 74, '#fff6c9'); g.fillStyle = lin(g, 0, y, 0, h * 0.75, ['#1487bd', '#2cc3cf', '#9cebe0']); g.fillRect(0, y, w, h)
      const shore = (d: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 12; x += 12) g.lineTo(x, h * 0.7 + d - (x / w) * h * 0.09 + 20 * Math.sin(x / 120)); g.lineTo(w + 12, h); g.fill() }; shore(-26, 'rgb(255 255 255 / .55)'); shore(0, '#fff'); shore(24, '#e9c98d'); shore(64, '#f6dfae')
      for (const [x, y0, k, lean] of [[0.1, 0.86, 1.1, 0.34], [0.95, 0.72, 0.8, -0.3]]) { const px = x * w, py = y0 * h, tx = px + lean * 420 * k, ty = py - 480 * k; g.strokeStyle = '#7b5232'; g.lineWidth = 26 * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + lean * 60 * k, py - 300 * k, tx, ty); g.stroke()
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, ex = tx + Math.cos(a) * 210 * k, ey = ty + Math.sin(a) * 110 * k + 70 * k; g.fillStyle = i % 2 ? '#1f8a55' : '#2fa868'; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * 130 * k, ty + Math.sin(a) * 90 * k - 70 * k, ex, ey); g.quadraticCurveTo(tx + Math.cos(a) * 100 * k, ty + Math.sin(a) * 60 * k + 4 * k, tx, ty); g.fill() } } break
    }
    case 'blossom': {
      all(lin(g, 0, 0, 0, h, ['#cfe4f7', '#fde6ee', '#f7c6d6'])); hill(g, w, h, h * 0.62, 40, 230, 2, '#d9b7cf'); hill(g, w, h, h * 0.74, 34, 280, 4, '#a883a8'); tree(g, w * 0.13, h * 0.84, 1.15, '#5a3a48', ['#ffd3e0', '#ffb0c8', '#fff0f5', '#f78fb0'], 4); tree(g, w * 0.9, h * 0.8, 0.9, '#5a3a48', ['#ffd3e0', '#ffb0c8', '#fff0f5', '#f78fb0'], 19); hill(g, w, h, h * 0.84, 22, 320, 1, '#6c5274')
      for (let i = 0; i < 90; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate(r() * TAU); g.globalAlpha = 0.6 + r() * 0.4; g.fillStyle = i % 2 ? '#ffc2d4' : '#fff'; g.beginPath(); g.ellipse(0, 0, 11, 6, 0, 0, TAU); g.fill(); g.restore() } break
    }
    case 'autumn': {
      all(lin(g, 0, 0, 0, h, ['#fbe3b4', '#f7b267', '#d9713c'])); disc(g, w * 0.62, h * 0.24, 86, '#fff3cf'); hill(g, w, h, h * 0.6, 44, 220, 1, '#c9693b'); for (let x = 0, i = 0; x < w; x += 74, i++) { const y = h * 0.7 + 22 * Math.sin(x / 140), q = 40 + r() * 44; g.fillStyle = '#5a2d22'; g.fillRect(x - 5, y - 60, 10, 90); disc(g, x, y - 80, q, ['#d1492e', '#e88b2e', '#b83a26', '#f0b23c'][i % 4]) } hill(g, w, h, h * 0.72, 22, 260, 2, '#8a3d28'); tree(g, w * 0.1, h * 0.92, 1.25, '#3a1d1a', ['#e2572e', '#f39a32', '#c43b27', '#f7c04a'], 6); hill(g, w, h, h * 0.88, 20, 320, 5, '#4a2220')
      for (let i = 0; i < 46; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate(r() * TAU); g.fillStyle = ['#e2572e', '#f39a32', '#f7c04a'][i % 3]; g.beginPath(); g.ellipse(0, 0, 14, 7, 0, 0, TAU); g.fill(); g.restore() } break
    }
    case 'fields': { // mustard fields
      const y = h * 0.42; all(lin(g, 0, 0, 0, y, ['#4d9fe0', '#cfeafc'])); for (const [a, b, c] of [[0.2, 0.14, 1], [0.66, 0.2, 1.3]]) for (const [p, q, s] of [[-70, 8, 40], [-10, -10, 58], [60, 6, 44]]) disc(g, a * w + p * c, b * h + q * c, s * c, 'rgb(255 255 255 / .92)'); hill(g, w, h, y - 10, 24, 200, 2, '#6fa58a'); const x = w * 0.56
      for (let i = -26; i < 26; i++) { g.fillStyle = i % 2 ? '#f6cf32' : '#6f9a34'; poly(g, [x + i * 26, y + 8, x + (i + 1) * 26, y + 8, x + (i + 1) * 290, h, x + i * 290, h]); g.fill() } g.fillStyle = lin(g, 0, y, 0, h, ['rgb(255 246 190 / .55)', 'rgb(90 90 20 / .25)']); g.fillRect(0, y + 8, w, h)
      for (let i = 0; i < 620; i++) { const t = r() ** 0.6; g.globalAlpha = 0.9; disc(g, r() * w, y + 14 + t * (h - y), 1.5 + t * 6, i % 3 ? '#ffe45c' : '#fff3a0') } g.globalAlpha = 1; break
    }
    case 'lake': {
      const y = h * 0.5; g.save(); g.beginPath(); g.rect(0, 0, w, y); g.clip(); const top = () => { g.fillStyle = lin(g, 0, 0, 0, y, ['#23385f', '#c97b84', '#ffd7a8']); g.fillRect(0, 0, w, y); disc(g, w * 0.62, y * 0.62, 62, '#fff2cf'); const m = dice(5); for (const [c, t, st] of [['#7d6d92', 0.55, 230], ['#3f4a72', 0.4, 190]] as const) for (let x = -80; x < w + st; x += st) { const q = y - y * t * (0.6 + m() * 0.6); g.fillStyle = c; poly(g, [x, q, x + st * 1.1, y, x - st * 1.1, y]); g.fill() } pines(g, w, y + 4, 90, 34, '#1d2c4a', 7) }; top(); g.restore()
      g.save(); g.translate(0, y * 2); g.scale(1, -1); g.beginPath(); g.rect(0, 0, w, y); g.clip(); top(); g.restore(); g.fillStyle = lin(g, 0, y, 0, h, ['rgb(20 40 80 / .25)', 'rgb(12 22 50 / .8)']); g.fillRect(0, y, w, h); g.fillStyle = 'rgb(255 255 255 / .2)'; for (let i = 0; i < 70; i++) { const t = r(); g.fillRect(r() * w, y + 6 + t * (h - y), 40 + r() * 170, 2 + t * 3) } break
    }
    case 'galaxy': {
      all('#070716'); g.save(); g.translate(w / 2, h * 0.42); g.rotate(-0.6); for (let i = 0; i < 120; i++) { const x = (r() - 0.5) * R * 1.2, y = (r() + r() - 1) * S * 0.24; glow(g, x, y, 60 + r() * 190, `rgb(${['150 80 230', '60 110 240', '240 110 180', '90 200 235'][i % 4]} / ${0.05 + r() * 0.12})`) } glow(g, 0, 0, S * 0.26, 'rgb(255 235 215 / .75)')
      for (let i = 0; i < 900; i++) { g.globalAlpha = 0.3 + r() * 0.7; disc(g, (r() - 0.5) * R * 1.2, (r() + r() + r() - 1.5) * S * 0.4, 0.8 + r() * 2, '#fff') } g.restore(); stars(g, w, h, 120); disc(g, w * 0.8, h * 0.17, 70, lin(g, w * 0.8 - 70, 0, w * 0.8 + 70, 0, ['#ffc48a', '#8a3f5e'])); g.strokeStyle = 'rgb(255 220 180 / .8)'; g.lineWidth = 7; g.beginPath(); g.ellipse(w * 0.8, h * 0.17, 122, 26, -0.35, -0.35, Math.PI + 0.35); g.stroke(); break
    }
    case 'balloons': {
      all(lin(g, 0, 0, 0, h, ['#7ac1ee', '#fbe0c8', '#f6b48c'])); hill(g, w, h, h * 0.74, 44, 240, 1, '#c98a76'); hill(g, w, h, h * 0.84, 34, 300, 3, '#7f5668'); const c = [['#ef5d60', '#fff1d6'], ['#3c7dd9', '#ffd35c'], ['#35a58c', '#fff1d6'], ['#8a54c7', '#ff9fb2'], ['#f59a3d', '#d4483f']]
      for (const [i, [x, y, q]] of [[0.2, 0.26, 92], [0.72, 0.19, 128], [0.46, 0.46, 60], [0.9, 0.5, 74], [0.08, 0.56, 52]].entries()) { const X = x * w, Y = y * h; g.save(); g.beginPath(); g.moveTo(X - q * 0.26, Y + q * 1.3); g.bezierCurveTo(X - q * 1.5, Y + q * 0.1, X - q, Y - q, X, Y - q); g.bezierCurveTo(X + q, Y - q, X + q * 1.5, Y + q * 0.1, X + q * 0.26, Y + q * 1.3); g.fillStyle = c[i][0]; g.fill(); g.clip(); g.fillStyle = c[i][1]; for (const e of [0.95, 0.28]) { g.beginPath(); g.ellipse(X, Y, q * e, q * 1.5, 0, 0, TAU); if (e > 0.5) g.ellipse(X, Y, q * 0.62, q * 1.5, 0, 0, TAU, true); g.fill() } g.restore(); g.strokeStyle = '#5b3a2c'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X - q * 0.22, Y + q * 1.3); g.lineTo(X - q * 0.16, Y + q * 1.6); g.moveTo(X + q * 0.22, Y + q * 1.3); g.lineTo(X + q * 0.16, Y + q * 1.6); g.stroke(); g.fillStyle = '#7b4a30'; g.fillRect(X - q * 0.18, Y + q * 1.6, q * 0.36, q * 0.24) } break
    }
    case 'fireworks': {
      all(lin(g, 0, 0, 0, h, ['#070b22', '#1a1c4a', '#4a2a5e'])); stars(g, w, h * 0.6, 60); g.lineCap = 'round'
      for (const [x, y, q, c] of [[0.28, 0.24, 0.27, '255 205 90'], [0.74, 0.18, 0.21, '255 110 140'], [0.6, 0.47, 0.25, '110 210 255'], [0.13, 0.55, 0.16, '150 240 170'], [0.92, 0.5, 0.15, '220 150 255']] as const) { const X = x * w, Y = y * h, L = q * S; glow(g, X, Y, L * 1.1, `rgb(${c} / .3)`); for (let i = 0; i < 46; i++) { const a = (i / 46) * TAU + r() * 0.1, l = L * (0.72 + r() * 0.3), ex = X + Math.cos(a) * l, ey = Y + Math.sin(a) * l + L * 0.1; g.strokeStyle = lin(g, X, Y, ex, ey, [`rgb(${c} / 0)`, `rgb(${c} / .95)`]); g.lineWidth = 3.5; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * 0.6, Y + Math.sin(a) * l * 0.6, ex, ey); g.stroke(); disc(g, ex, ey, 4.5, '#fff') } } hill(g, w, h, h * 0.86, 16, 200, 1, '#0a0a1c'); break
    }
    case 'bokeh': all(lin(g, 0, 0, w, h, ['#1c1036', '#5a1f4f', '#b2503f'])); for (let i = 0; i < 64; i++) { const x = r() * w, y = r() * h, q = 24 + r() * 96, c = ['255 200 120', '255 130 120', '255 240 200', '230 120 200'][i % 4]; g.fillStyle = `rgb(${c} / ${0.08 + r() * 0.24})`; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); g.strokeStyle = `rgb(${c} / .3)`; g.lineWidth = 2; g.stroke() } break
    case 'mesh': all('#f3a6c8'); for (const [x, y, q, c] of [[0.1, 0.1, 0.75, '255 196 120'], [0.95, 0.05, 0.7, '120 170 255'], [0.05, 0.9, 0.7, '150 110 245'], [0.9, 0.85, 0.75, '60 205 200'], [0.5, 0.45, 0.45, '255 235 225']] as const) { glow(g, x * w, y * h, q * R * 0.72, `rgb(${c} / 1)`) } break
    case 'paper': { // layers of cut paper
      const c = ['#fdeccd', '#fbc58f', '#f58e6c', '#d9597a', '#8f3f86', '#4d2c73', '#231a4a']; all(c[0]); disc(g, w * 0.68, h * 0.22, 78, '#f58e6c'); c.slice(1).forEach((q, i) => { g.save(); g.shadowColor = 'rgb(50 10 40 / .4)'; g.shadowBlur = 24; g.shadowOffsetY = -6; hill(g, w, h, h * (0.32 + i * 0.115), 50 - i * 3, 170 + i * 24, i * 1.7, q); g.restore() }); break
    }
    case 'crystal': { // low-poly facets
      const n = 9, m = Math.round((n * h) / w), p: number[][][] = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => [((i + (i % n ? (r() - 0.5) * 0.7 : 0)) / n) * w, ((j + (j % m ? (r() - 0.5) * 0.7 : 0)) / m) * h]))
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const t of [[p[j][i], p[j][i + 1], p[j + 1][i]], [p[j][i + 1], p[j + 1][i + 1], p[j + 1][i]]]) { const k = (i / n + j / m) / 2; g.fillStyle = `hsl(${188 + k * 120} 62% ${38 + r() * 24}%)`; g.strokeStyle = g.fillStyle; g.lineWidth = 1.5; poly(g, t.flat()); g.fill(); g.stroke() } break
    }
    case 'mandala': {
      all(lin(g, 0, 0, w, h, ['#7a1f3d', '#3b1240'])); const X = w / 2, Y = h * 0.44, q = R * 0.5; const c = ['#ffce54', '#ff8a5c', '#ff5f8f', '#ffe6b0', '#59d0c0']
      for (let k = 9; k > 0; k--) { const n = 8 + k * 4, a = q * (k / 9), b = q * 0.075; g.globalAlpha = 0.85; for (let i = 0; i < n; i++) { g.save(); g.translate(X, Y); g.rotate(((i + (k % 2) / 2) / n) * TAU); g.strokeStyle = c[k % 5]; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -a + b * 1.3); g.quadraticCurveTo(b * 0.95, -a + b * 0.2, 0, -a - b * 0.6); g.quadraticCurveTo(-b * 0.95, -a + b * 0.2, 0, -a + b * 1.3); g.stroke(); disc(g, 0, -a + b * 0.3, 6, c[(k + 2) % 5]); g.restore() } } g.globalAlpha = 1; break
    }
    case 'retro': all('#fbe6c2'); ['#2b4c5e', '#2f9a8f', '#f2b33d', '#ee7d3b', '#d6453d'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 62; g.beginPath(); const d = i * 62; g.moveTo(-40, h * 0.3 + d); g.lineTo(w * 0.34, h * 0.3 + d); g.bezierCurveTo(w * 0.62, h * 0.3 + d, w * 0.42, h * 0.62 + d, w * 0.7, h * 0.62 + d); g.lineTo(w + 40, h * 0.62 + d); g.stroke() }); disc(g, w * 0.76, h * 0.24, 108, '#ee7d3b'); break
    case 'plan': all('#1d4f91'); g.strokeStyle = 'rgb(255 255 255 / .16)'; g.lineWidth = 1.5; for (let x = 0; x < w; x += 36) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() } for (let y = 0; y < h; y += 36) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() } g.strokeStyle = 'rgb(255 255 255 / .4)'; g.lineWidth = 3; for (const [q, e] of [[0.42, 0.2], [0.36, 0.17], [0.3, 0.14]]) { g.beginPath(); g.roundRect(w / 2 - S * q, h * 0.4 - S * e, S * q * 2, S * e * 2, S * e); g.stroke() } g.setLineDash([14, 10]); g.beginPath(); g.moveTo(0, h * 0.4); g.lineTo(w, h * 0.4); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.setLineDash([]); break
    case 'pitch': { // football field from above, with the ball
      for (let i = 0, n = Math.ceil(h / 120); i < n; i++) { g.fillStyle = i % 2 ? '#3f9a4e' : '#4bab5a'; g.fillRect(0, i * 120, w, 121) } glow(g, w * 0.5, h * 0.35, R * 0.5, 'rgb(255 255 210 / .28)'); g.strokeStyle = 'rgb(255 255 255 / .88)'; g.lineWidth = 7; const m = 44, y = h * 0.4, q = S * 0.19
      g.strokeRect(m, -20, w - 2 * m, h - m); g.beginPath(); g.moveTo(m, y); g.lineTo(w - m, y); g.stroke(); g.beginPath(); g.arc(w / 2, y, q, 0, TAU); g.stroke(); disc(g, w / 2, y, 9, '#fff'); g.strokeRect(w / 2 - S * 0.3, h - m - 20 - S * 0.24, S * 0.6, S * 0.24); g.strokeRect(w / 2 - S * 0.14, h - m - 20 - S * 0.1, S * 0.28, S * 0.1); g.beginPath(); g.arc(w / 2, h - m - 20 - S * 0.24, S * 0.1, Math.PI, TAU); g.stroke()
      const bx = w * 0.27, by = y - S * 0.13, b = 58; g.fillStyle = 'rgb(0 40 0 / .3)'; g.beginPath(); g.ellipse(bx + 14, by + 20, b, b * 0.92, 0, 0, TAU); g.fill(); g.save(); g.beginPath(); g.arc(bx, by, b, 0, TAU); g.clip(); disc(g, bx, by, b, '#fff'); g.strokeStyle = '#1b2026'; g.lineWidth = 3.5; const five = (x: number, z: number, d: number, a: number) => { g.fillStyle = '#1b2026'; poly(g, Array.from({ length: 5 }, (_, i) => [x + d * Math.cos(a + (i * TAU) / 5), z + d * Math.sin(a + (i * TAU) / 5)]).flat()); g.fill() }; five(bx, by, 20, -Math.PI / 2); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * TAU) / 5; g.beginPath(); g.moveTo(bx + 20 * Math.cos(a), by + 20 * Math.sin(a)); g.lineTo(bx + 44 * Math.cos(a), by + 44 * Math.sin(a)); g.stroke(); five(bx + 56 * Math.cos(a), by + 56 * Math.sin(a), 18, a + Math.PI) } g.restore(); break
    }
    case 'tiles': { // the route as a repeated pattern
      all(lin(g, 0, 0, w, h, ['#0f5f6b', '#133a5e'])); const q = 210, c = ['#ffd166', '#ff8fa3', '#8ce0d0', '#ffffff']; let i = 0; for (let y = -40, j = 0; y < h; y += q, j++) for (let x = j % 2 ? -q / 2 : 0; x < w; x += q, i++) { g.save(); g.translate(x + 25, y + 25); g.translate(80, 80); g.rotate(((i % 4) * Math.PI) / 2); g.translate(-80, -80); trace(g, o.shape!, 160); g.strokeStyle = c[(i + j) % 4]; g.globalAlpha = 0.75; g.lineWidth = 6; g.stroke(); g.restore() } break
    }
    case 'stripes': { // one stripe for each slice of the run, cool to warm with the heart rate
      const n = 60, v = Array.from({ length: n }, (_, i) => { const x = o.hr!.slice(Math.floor((i / n) * o.hr!.length), Math.max(Math.floor((i / n) * o.hr!.length) + 1, Math.floor(((i + 1) / n) * o.hr!.length))); return x.reduce((a, b) => a + b, 0) / x.length }), lo = Math.min(...v), hi = Math.max(...v); v.forEach((q, i) => { const t = (q - lo) / (hi - lo || 1); g.fillStyle = t < 0.5 ? `hsl(208 ${78 - t * 60}% ${32 + t * 76}%)` : `hsl(${14 - t * 8} ${50 + t * 32}% ${104 - t * 62}%)`; g.fillRect((i / n) * w, 0, w / n + 1, h) }); break
    }
  }
}
