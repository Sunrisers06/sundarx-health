import { dice, disc, flake, glow, lin, slope, TAU, type G } from './pen.ts'

/** Weather and light laid over a photo or a background. `k` from 0.1 to 1 is how much of it there is. */
export type Fx = 'none' | 'rain' | 'snow' | 'ice' | 'mist' | 'sun' | 'lights' | 'petals' | 'leaves' | 'party' | 'flies' | 'leak'
export const EFFECTS: [Fx, string][] = [['none', 'None'], ['rain', 'Rain'], ['snow', 'Snow'], ['ice', 'Ice frost'], ['mist', 'Mist'], ['sun', 'Sunshine'], ['lights', 'Lights'], ['petals', 'Petals'], ['leaves', 'Leaves'], ['party', 'Confetti'], ['flies', 'Fireflies'], ['leak', 'Film light']]

export function paintFx(g: G, w: number, h: number, fx: Fx, k: number) {
  if (fx === 'none') return
  const r = dice(23), R = Math.hypot(w, h), many = (w * h) / 1166400
  g.save(); g.lineCap = 'round'
  const fall = (n: number, colors: string[], a: number, b: number, square = false) => { for (let i = 0; i < n * many * k; i++) { const q = 0.6 + r() * 1.1; g.save(); g.translate(r() * w, r() * h); g.rotate(r() * TAU); g.scale(q, q); g.globalAlpha = 0.7 + r() * 0.3; g.fillStyle = colors[i % colors.length]; if (square) g.fillRect(-a, -b, a * 2, b * 2); else { g.beginPath(); g.moveTo(-a, 0); g.quadraticCurveTo(0, -b * 2, a, 0); g.quadraticCurveTo(0, b * 2, -a, 0); g.fill() } g.restore() } }
  switch (fx) {
    case 'rain': g.fillStyle = `rgb(28 44 70 / ${0.32 * k})`; g.fillRect(0, 0, w, h)
      for (let i = 0; i < 420 * many * k; i++) { const x = r() * (w + 160), y = r() * (h + 100) - 100, l = 50 + r() * 120; g.strokeStyle = `rgb(228 238 252 / ${0.2 + r() * 0.5})`; g.lineWidth = 1.5 + r() * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.2, y + l); g.stroke() }
      for (let i = 0; i < 70 * many * k; i++) { const x = r() * w, y = r() * h, q = 5 + r() ** 2 * 17; g.fillStyle = lin(g, x, y - q, x, y + q, ['rgb(20 30 48 / .4)', 'rgb(235 243 255 / .65)']); g.beginPath(); g.ellipse(x, y, q * 0.85, q, 0, 0, TAU); g.fill(); g.fillStyle = 'rgb(255 255 255 / .85)'; g.beginPath(); g.arc(x - q * 0.3, y - q * 0.35, q * 0.18, 0, TAU); g.fill() } break
    case 'snow': g.strokeStyle = 'rgb(255 255 255 / .92)'; for (let i = 0; i < 380 * many * k; i++) { g.globalAlpha = 0.5 + r() * 0.5; const q = 2 + r() ** 3 * 13; if (q > 11) { g.lineWidth = 2.5; flake(g, r() * w, r() * h, q * 1.7, r()) } else disc(g, r() * w, r() * h, q, '#fff') } g.globalAlpha = 1; g.fillStyle = slope(g, 0, h - 90 * k, 0, h, [0, 'rgb(255 255 255 / 0)'], [1, `rgb(255 255 255 / ${0.6 * k})`]); g.fillRect(0, h - 90 * k, w, 90 * k); break
    case 'ice': { // frost growing in from the edges
      const e = g.createRadialGradient(w / 2, h / 2, R * (0.44 - 0.2 * k), w / 2, h / 2, R * 0.52); e.addColorStop(0, 'rgb(225 243 255 / 0)'); e.addColorStop(1, `rgb(225 243 255 / ${0.4 + 0.5 * k})`); g.fillStyle = e; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'
      const fern = (x: number, y: number, a: number, len: number, deep: number) => { const n = Math.max(3, Math.round(len / 20)); let px = x, py = y; for (let i = 0; i < n; i++) { a += (r() - 0.5) * 0.16; const qx = px + (Math.cos(a) * len) / n, qy = py + (Math.sin(a) * len) / n; g.globalAlpha = (0.85 - 0.45 * (i / n)) * (deep ? 1 : 0.8); g.lineWidth = (deep ? 3.6 : 1.8) * (1 - (0.6 * i) / n); g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); px = qx; py = qy; if (deep) for (const s of [-1, 1]) fern(px, py, a + s * 0.95, len * 0.34 * (1 - i / n), deep - 1) } }
      const total = 2 * (w + h); for (let i = 0; i < 44; i++) { const at = ((i + r() * 0.7) / 44) * total, l = (70 + r() * 230) * (0.45 + 0.75 * k); if (at < w) fern(at, 0, Math.PI / 2 + (r() - 0.5) * 0.7, l, 2); else if (at < w + h) fern(w, at - w, Math.PI + (r() - 0.5) * 0.7, l, 2); else if (at < 2 * w + h) fern(at - w - h, h, -Math.PI / 2 + (r() - 0.5) * 0.7, l, 2); else fern(0, at - 2 * w - h, (r() - 0.5) * 0.7, l, 2) } break
    }
    case 'mist': for (let i = 0; i < 26; i++) { g.save(); g.translate(r() * w, h * (0.2 + r() * 0.8)); g.scale(2.6, 0.6); glow(g, 0, 0, 160 + r() * 180, `rgb(240 245 248 / ${0.42 * k})`); g.restore() } break
    case 'sun': { g.globalCompositeOperation = 'screen'; const x = w * 0.12, y = h * 0.06; glow(g, x, y, R * 0.75, `rgb(255 205 120 / ${0.85 * k})`); glow(g, x, y, R * 0.2, `rgb(255 250 225 / ${k})`); for (let i = 0; i < 11; i++) { const a = 0.15 + i * 0.135, b = 0.025 + r() * 0.035; g.fillStyle = `rgb(255 230 170 / ${0.16 * k})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a - b) * R, y + Math.sin(a - b) * R); g.lineTo(x + Math.cos(a + b) * R, y + Math.sin(a + b) * R); g.fill() } for (const [t, q, c] of [[0.34, 46, '255 180 120'], [0.5, 84, '150 220 190'], [0.62, 30, '255 230 150'], [0.8, 120, '170 160 255']] as const) { g.fillStyle = `rgb(${c} / ${0.28 * k})`; g.beginPath(); g.arc(x + (w - 2 * x) * t, y + (h - 2 * y) * t, q, 0, TAU); g.fill() } break }
    case 'lights': g.globalCompositeOperation = 'screen'; for (let i = 0; i < 46 * many * (0.4 + 0.6 * k); i++) { const q = 26 + r() * 84, c = ['255 200 120', '255 130 130', '130 190 255', '255 240 200', '220 140 255'][i % 5]; g.fillStyle = `rgb(${c} / ${(0.12 + r() * 0.34) * k})`; g.beginPath(); g.arc(r() * w, r() * h, q, 0, TAU); g.fill(); g.strokeStyle = `rgb(${c} / ${0.4 * k})`; g.lineWidth = 2; g.stroke() } break
    case 'petals': fall(130, ['#ffc4d6', '#fff0f5', '#ff9dbb'], 17, 9); break
    case 'leaves': fall(90, ['#e2572e', '#f39a32', '#f7c04a', '#a8452a'], 24, 11); break
    case 'party': fall(220, ['#ffd24a', '#ff6f6e', '#5fdcc0', '#6fb0ff', '#fff', '#c98bff'], 13, 6, true); break
    case 'flies': g.fillStyle = `rgb(8 14 34 / ${0.35 * k})`; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'screen'; for (let i = 0; i < 110 * many * k; i++) { const x = r() * w, y = h * (0.15 + r() * 0.85), q = 12 + r() * 32; glow(g, x, y, q, 'rgb(255 226 110 / .8)'); disc(g, x, y, q * 0.14, '#fffbe0') } break
    case 'leak': g.globalCompositeOperation = 'screen'; g.fillStyle = lin(g, 0, 0, w * 0.5, 0, [`rgb(255 90 40 / ${0.85 * k})`, `rgb(255 170 60 / ${0.4 * k})`, 'rgb(255 170 60 / 0)']); g.fillRect(0, 0, w, h); glow(g, w, h * 0.7, R * 0.42, `rgb(255 60 130 / ${0.7 * k})`); glow(g, w * 0.7, 0, R * 0.3, `rgb(255 200 90 / ${0.45 * k})`); break
  }
  g.restore()
}
