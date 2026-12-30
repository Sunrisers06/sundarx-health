import { dice, disc, glow, hill, lin, stars, TAU, type G } from './pen.ts'
import { ARMY, paintArmy, type Army } from './camo.ts'
import { paintMore, type More } from './scenery.ts'

/** Drawn backgrounds for the day picture. Everything is made here from shapes, so no picture files and no rights to clear. */
export type Back = More | Army | 'dawn' | 'night' | 'forest' | 'peaks' | 'ocean' | 'desert' | 'city' | 'aurora' | 'track' | 'neon' | 'topo' | 'rays' | 'dots' | 'party' | 'route' | 'ridge' | 'pulse' | 'coral' | 'ink' | 'own' | 'clear'
export const BACK_GROUPS: [string, [Back, string][]][] = [
  ['Weather', [['rain', 'Rain'], ['snow', 'Snow'], ['ice', 'Ice'], ['storm', 'Storm'], ['mist', 'Mist'], ['rainbow', 'Rainbow'], ['aurora', 'Aurora'], ['night', 'Night']]],
  ['Places', [['dawn', 'Dawn'], ['road', 'Open road'], ['peaks', 'Snow peaks'], ['forest', 'Forest'], ['ocean', 'Ocean'], ['beach', 'Beach'], ['lake', 'Lake'], ['fields', 'Mustard field'], ['blossom', 'Blossom'], ['autumn', 'Autumn'], ['desert', 'Desert'], ['city', 'City'], ['pitch', 'Football pitch'], ['balloons', 'Balloons'], ['galaxy', 'Galaxy']]],
  ['Army', ARMY],
  ['From your activity', [['route', 'Your route'], ['tiles', 'Route pattern'], ['ridge', 'Heart ridges'], ['pulse', 'Heart pulse'], ['stripes', 'Heart stripes']]],
  ['Creative', [['fireworks', 'Fireworks'], ['bokeh', 'Soft lights'], ['mesh', 'Soft colours'], ['paper', 'Cut paper'], ['crystal', 'Crystal'], ['mandala', 'Mandala'], ['retro', 'Retro'], ['plan', 'Blueprint'], ['track', 'Track'], ['neon', 'Neon'], ['topo', 'Map lines'], ['rays', 'Sun rays'], ['dots', 'Dots'], ['party', 'Confetti']]],
  ['Plain', [['coral', 'Coral'], ['ink', 'Dark'], ['own', 'Your colours'], ['clear', 'See-through']]],
]
export const BACKS: [Back, string][] = BACK_GROUPS.flatMap(g => g[1])
export interface Own { shape?: number[] | null; hr?: number[]; colors: [string, string] }
/** Backgrounds made from the run need its route or its heart rate. */
export const canBack = (b: Back, o: Own) => (b === 'route' || b === 'tiles' ? !!o.shape : b === 'ridge' || b === 'pulse' || b === 'stripes' ? (o.hr?.length ?? 0) > 60 : true)

const smooth = (xs: number[], n: number) => Array.from({ length: n }, (_, i) => { const a = Math.floor((i / n) * xs.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * xs.length)); return xs.slice(a, b).reduce((p, q) => p + q, 0) / (b - a) })

const HILLS = { dawn: [['#f7b7a8', '#fbe3d6', '#c9d9ec'], '#ff9d86', ['#e9a9a4', '#9fb0cc', '#5d7398', '#34476a']], night: [['#111a33', '#27365f', '#4a5a86'], '#f3ecd2', ['#33436d', '#26345a', '#1a2543', '#10182d']], forest: [['#cfe6dc', '#eaf3e2', '#bcd8c0'], '#ffe7a3', ['#9cc3a4', '#6fa283', '#3f7560', '#234a3e']] } as const

export function paintBack(g: G, w: number, h: number, back: Back, o: Own) {
  if (back === 'clear') return
  const r = dice(7), all = (f: string | CanvasGradient) => { g.fillStyle = f; g.fillRect(0, 0, w, h) }
  g.save()
  switch (back) {
    case 'dawn': case 'night': case 'forest': {
      const [sky, sun, hills] = HILLS[back]; all(lin(g, 0, 0, 0, h, [...sky])); if (back === 'night') stars(g, w, h * 0.5, 90)
      disc(g, w * 0.73, h * (back === 'night' ? 0.16 : 0.4), back === 'night' ? 58 : 96, sun)
      hill(g, w, h, h * 0.52, 46, 190, 0.6, hills[0]); hill(g, w, h, h * 0.63, 52, 230, 2.4, hills[1])
      if (back === 'forest') for (let row = 0; row < 2; row++) for (let x = -20; x < w + 60; x += 46 - row * 4) { const y = h * (row ? 0.86 : 0.74) + 26 * Math.sin(x / 150 + row), t = 90 + r() * 80 + row * 40; g.fillStyle = row ? '#1f4439' : '#3f7560'; g.beginPath(); g.moveTo(x, y - t); g.lineTo(x + 34, y + 30); g.lineTo(x - 34, y + 30); g.fill() }
      hill(g, w, h, h * 0.75 + (back === 'forest' ? 30 : 0), back === 'forest' ? 20 : 40, 260, 4.2, back === 'forest' ? 'rgb(35 74 62 / .55)' : hills[2]); hill(g, w, h, h * 0.88, 26, 300, 1.4, hills[3]); break
    }
    case 'peaks': {
      all(lin(g, 0, 0, 0, h, ['#5b8fd0', '#a9cdf0', '#eef6fc'])); glow(g, w * 0.2, h * 0.18, 420, 'rgb(255 246 214 / .9)'); disc(g, w * 0.2, h * 0.18, 58, '#fff8df')
      const range = (y: number, top: number, step: number, rock: string, snow: string) => { for (let x = -step; x < w + step; x += step) { const a = x + (r() - 0.5) * step * 0.5, t = y - top * (0.65 + r() * 0.5), b = step * 1.05
        g.fillStyle = rock; g.beginPath(); g.moveTo(a, t); g.lineTo(a + b, h); g.lineTo(a - b, h); g.fill()
        const k = (h - t) / b, d = 0.3 * (y - t); g.fillStyle = snow; g.beginPath(); g.moveTo(a, t); g.lineTo(a + d / k, t + d); g.lineTo(a + (d / k) * 0.45, t + d * 0.72); g.lineTo(a + 2, t + d * 1.15); g.lineTo(a - (d / k) * 0.5, t + d * 0.75); g.lineTo(a - d / k, t + d); g.fill() } }
      range(h * 0.7, h * 0.36, 300, '#8aa6cc', '#f6fbff'); range(h * 0.86, h * 0.36, 380, '#48638f', '#fff'); hill(g, w, h, h * 0.9, 26, 260, 1, '#22365a'); break
    }
    case 'ocean': {
      const y = h * 0.52; all(lin(g, 0, 0, 0, y, ['#3b2f6b', '#c4577b', '#ffb27a'])); const x = w * 0.5
      glow(g, x, y, 460, 'rgb(255 220 150 / .75)'); g.save(); g.beginPath(); g.rect(0, 0, w, y); g.clip(); disc(g, x, y - 20, 120, '#ffe2a6'); g.restore()
      g.fillStyle = lin(g, 0, y, 0, h, ['#c65f76', '#3c3f78', '#141a3c']); g.fillRect(0, y, w, h - y)
      for (let i = 0; i < 46; i++) { const t = i / 46, yy = y + 8 + t * t * (h - y), len = (60 + 260 * t) * (0.4 + r()); g.globalAlpha = 0.75 * (1 - t); g.fillStyle = '#ffdca0'; g.beginPath(); g.roundRect(x - len / 2 + (r() - 0.5) * 150 * (0.4 + t), yy, len, 4 + 7 * t, 6); g.fill() } g.globalAlpha = 1; break
    }
    case 'desert': {
      all(lin(g, 0, 0, 0, h, ['#f6a35c', '#fbd08f', '#fde9c4'])); disc(g, w * 0.3, h * 0.3, 120, '#fff3d0')
      const dune = (y: number, amp: number, k: number, s: number, a: string, b: string) => { hill(g, w, h, y, amp, k, s, lin(g, 0, y - amp, w, h, [a, b])) }
      dune(h * 0.56, 40, 300, 1, '#e59a55', '#c9743c'); dune(h * 0.68, 60, 340, 3.4, '#d27c3f', '#a8522c'); dune(h * 0.82, 46, 380, 5.4, '#b05a31', '#6f2f20')
      for (const [x, y, k] of [[w * 0.82, h * 0.6, 1.1], [w * 0.13, h * 0.7, 0.8]]) { g.strokeStyle = '#5d4a2c'; g.lineCap = 'round'; g.lineWidth = 26 * k; g.beginPath(); g.moveTo(x, y + 50 * k); g.lineTo(x, y - 130 * k); g.moveTo(x, y - 20 * k); g.lineTo(x + 50 * k, y - 20 * k); g.lineTo(x + 50 * k, y - 80 * k); g.moveTo(x, y); g.lineTo(x - 48 * k, y); g.lineTo(x - 48 * k, y - 50 * k); g.lineJoin = 'round'; g.stroke() } break
    }
    case 'city': {
      all(lin(g, 0, 0, 0, h, ['#1d1b4b', '#6b3a7d', '#f08a6b', '#ffc98f'])); disc(g, w * 0.76, h * 0.42, 100, '#ffd9a0')
      for (const [y, c, lit] of [[0.5, '#6a4679', 0], [0.6, '#3d2c5b', 0.22], [0.7, '#1c1a38', 0.4]] as const) for (let x = -20; x < w;) { const bw = 60 + r() * 90, t = h * y - r() * h * 0.2; g.fillStyle = c; g.fillRect(x, t, bw + 1, h - t); if (r() > 0.7) g.fillRect(x + bw / 2 - 3, t - 60, 6, 60)
        for (let a = x + 14; lit && a < x + bw - 20; a += 24) for (let b = t + 20; b < h * 0.8; b += 34) if (r() < lit) { g.fillStyle = '#ffdd94'; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(a, b, 11, 16); g.globalAlpha = 1 } x += bw } break
    }
    case 'aurora': {
      all(lin(g, 0, 0, 0, h, ['#050b1f', '#0b2140', '#123a4c'])); stars(g, w, h * 0.6, 110); g.globalCompositeOperation = 'screen'
      for (const [c, y, s] of [['60 230 160', 0.16, 0], ['70 180 240', 0.24, 2], ['190 90 230', 0.1, 4]] as const) for (let x = 0; x < w; x += 7) { const t = h * y + 90 * Math.sin(x / 210 + s) + 36 * Math.sin(x / 67 + s), len = h * (0.28 + 0.1 * Math.sin(x / 120 + s)); g.fillStyle = lin(g, 0, t, 0, t + len, [`rgb(${c} / 0)`, `rgb(${c} / .5)`, `rgb(${c} / 0)`]); g.fillRect(x, t, 8, len) }
      g.globalCompositeOperation = 'source-over'; hill(g, w, h, h * 0.72, 60, 180, 2, '#0a1c2c'); hill(g, w, h, h * 0.84, 34, 260, 0.4, '#050f1a'); break
    }
    case 'track': {
      all(lin(g, 0, 0, w, h, ['#d9593f', '#a93527'])); g.fillStyle = '#3f8f5a'; const cx = w * 1.05, cy = h * 1.02, R = Math.min(w, h)
      disc(g, cx, cy, R * 0.42, '#3f8f5a'); g.strokeStyle = 'rgb(255 255 255 / .85)'; g.lineWidth = 6; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(cx, cy, R * (0.42 + i * 0.105), 0, TAU); g.stroke() }
      g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let i = 0; i < 1400; i++) g.fillRect(r() * w, r() * h, 4, 4); g.globalAlpha = 0.5; g.fillStyle = '#fff'
      for (let i = 0; i < 6; i++) { const a = Math.PI * 1.21 + i * 0.012, q = R * (0.472 + i * 0.105); g.save(); g.translate(cx + q * Math.cos(a), cy + q * Math.sin(a)); g.rotate(a + Math.PI); g.font = '800 62px "Urbanist Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), 0, 0); g.restore() } break
    }
    case 'neon': {
      const y = h * 0.56, x = w / 2; all(lin(g, 0, 0, 0, h, ['#12062e', '#3a0f5e', '#12062e'])); stars(g, w, y, 60); glow(g, x, y - 90, 440, 'rgb(255 60 170 / .55)')
      g.save(); g.beginPath(); g.arc(x, y - 60, 190, 0, TAU); g.clip(); g.fillStyle = lin(g, 0, y - 250, 0, y + 100, ['#ffe066', '#ff5fa2', '#c42bd6']); g.fillRect(x - 200, y - 260, 400, 400); g.fillStyle = '#2a0b4c'; for (let i = 0; i < 7; i++) g.fillRect(x - 200, y - 110 + i * 26, 400, 4 + i * 2.2); g.restore()
      g.fillStyle = '#12062e'; g.fillRect(0, y, w, h); g.strokeStyle = '#ff4fc3'; g.lineWidth = 3; g.shadowColor = '#ff4fc3'; g.shadowBlur = 14
      g.beginPath(); for (let i = -16; i <= 16; i++) { g.moveTo(x + i * 46, y); g.lineTo(x + i * 330, h) } for (let i = 0; i < 12; i++) { const q = y + (h - y) * (i / 11) ** 2.2; g.moveTo(0, q); g.lineTo(w, q) } g.stroke(); break
    }
    case 'topo': {
      all(lin(g, 0, 0, w, h, ['#1f5c57', '#123a3d'])); g.lineWidth = 3
      for (const [x, y, n, s] of [[0.24, 0.26, 11, 1], [0.82, 0.62, 13, 4], [0.2, 0.92, 9, 7]]) for (let i = 1; i <= n; i++) { g.strokeStyle = i % 4 === 0 ? 'rgb(214 240 222 / .5)' : 'rgb(214 240 222 / .22)'; g.beginPath(); for (let a = 0; a <= 90; a++) { const t = (a / 90) * TAU, q = i * 44 * (1 + 0.2 * Math.sin(3 * t + s) + 0.1 * Math.sin(5 * t + s * 2 + i * 0.12)); g.lineTo(x * w + q * 1.25 * Math.cos(t), y * h + q * Math.sin(t)) } g.stroke() } break
    }
    case 'rays': {
      all('#f6b23c'); const x = w * 0.5, y = h * 0.46, R = Math.hypot(w, h); for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#ef7d45' : '#f6b23c'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, (i / 24) * TAU, ((i + 1) / 24) * TAU); g.fill() }
      glow(g, x, y, R * 0.55, 'rgb(255 244 205 / .85)'); break
    }
    case 'dots': {
      all(lin(g, 0, 0, w, h, ['#2f6fe0', '#6a3fd0'])); g.fillStyle = 'rgb(255 255 255 / .3)'; const step = 40
      for (let y = 0; y <= h + step; y += step) for (let x = (y / step) % 2 ? step / 2 : 0; x <= w + step; x += step) { const q = 17 * Math.max(0, 1 - Math.hypot(x - w, y) / (Math.hypot(w, h) * 0.86)); if (q > 0.8) { g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill() } } break
    }
    case 'party': {
      all(lin(g, 0, 0, w, h, ['#3a2a78', '#7b3a9a', '#e0568a'])); const c = ['#ffd24a', '#ff7f6e', '#6fe0c5', '#7db8ff', '#fff']
      for (let i = 0; i < 210; i++) { const y = r() ** 1.5 * h; g.save(); g.translate(r() * w, y); g.rotate(r() * TAU); g.globalAlpha = 0.95 - (0.6 * y) / h; g.fillStyle = c[i % 5]; if (i % 3) g.fillRect(-13, -6, 26, 12); else { g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill() } g.restore() } break
    }
    case 'route': {
      all(lin(g, 0, 0, w, h, ['#141b30', '#3a2147'])); const p = o.shape!, mx = Math.max(...p.filter((_, i) => i % 2 === 0)), my = Math.max(...p.filter((_, i) => i % 2 === 1))
      glow(g, w * 0.3, h * 0.3, w * 0.6, 'rgb(255 120 100 / .28)'); glow(g, w * 0.8, h * 0.7, w * 0.5, 'rgb(90 130 255 / .25)'); g.lineJoin = 'round'; g.lineCap = 'round'
      for (let i = 9; i >= 0; i--) { const k = (Math.max(w, h) / 1000) * (0.55 + i * 0.13); g.save(); g.translate(w / 2, h * 0.46); g.rotate((i * 5 * Math.PI) / 180); g.beginPath(); for (let q = 0; q < p.length; q += 2) g.lineTo((p[q] - mx / 2) * k, (p[q + 1] - my / 2) * k); g.strokeStyle = `hsl(${8 + i * 24} 90% 68%)`; g.globalAlpha = 0.6 - i * 0.05; g.lineWidth = 5; g.stroke(); g.restore() } break
    }
    case 'ridge': {
      all('#0e1118'); const rows = 22, per = 70, v = smooth(o.hr!, rows * per), lo = Math.min(...v), hi = Math.max(...v), top = h * 0.16, gap = (h * 0.74) / rows, x0 = w * 0.12, span = w * 0.76
      for (let i = 0; i < rows; i++) { const xs = v.slice(i * per, (i + 1) * per), base = top + i * gap, mean = xs.reduce((a, b) => a + b, 0) / per
        g.beginPath(); xs.forEach((q, j) => { const t = j / (per - 1), calm = Math.sin(Math.PI * t) ** 2.2, e = (q - lo) / (hi - lo || 1), d = Math.abs(q - mean) / 5; g.lineTo(x0 + t * span, base - calm * gap * (1.5 * e + 2.2 * Math.min(1, d)) - (j % 3) * 1.6 * calm) })
        g.fillStyle = '#0e1118'; g.fill(); g.strokeStyle = `hsl(${205 + (i / rows) * 160} 85% 74%)`; g.lineWidth = 3.4; g.lineJoin = 'round'; g.stroke() } break
    }
    case 'pulse': {
      all(lin(g, 0, 0, 0, h, ['#2b0f2e', '#7a1f3f', '#2b0f2e'])); const n = Math.round(w / 22), v = smooth(o.hr!, n), lo = Math.min(...v) - 4, hi = Math.max(...v), y = h * 0.42; glow(g, w / 2, y, w * 0.6, 'rgb(255 90 110 / .4)')
      v.forEach((q, i) => { const t = 24 + ((q - lo) / (hi - lo || 1)) * h * 0.3 * (0.72 + 0.28 * Math.sin(i * 1.9)); g.fillStyle = lin(g, 0, y - t, 0, y + t, ['#ffb199', '#ff5d6c', '#ffb199']); g.globalAlpha = 0.85; g.beginPath(); g.roundRect(i * 22 + 5, y - t, 12, t * 2, 6); g.fill() }); break
    }
    case 'coral': case 'ink': case 'own': {
      all(lin(g, 0, 0, w, h, back === 'coral' ? ['#f58a7c', '#b53a44'] : back === 'ink' ? ['#2a3347', '#0e131c'] : o.colors)); g.strokeStyle = back === 'ink' ? 'rgb(255 255 255 / .06)' : 'rgb(255 255 255 / .13)'; g.lineWidth = 3
      for (let i = 0; i < 9; i++) { g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.18 + i * h * 0.075 + 34 * Math.sin(x / 170 + i * 0.5) + 14 * Math.sin(x / 71 + i)); g.stroke() } break
    }
    default: if (ARMY.some(x => x[0] === back)) paintArmy(g, w, h, back as Army); else paintMore(g, w, h, back as More, o)
  }
  g.restore()
}
