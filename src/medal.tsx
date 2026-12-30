import { useId } from 'react'
import { Barbell, Fire, Footprints, Lightning, Mountains, Path, SunHorizon, Timer } from '@phosphor-icons/react'
import type { ChallengeKind } from '../shared/challenges.ts'

type P = [number, number]
const poly = (n: number, r: (i: number) => number, turn = -90): P[] => Array.from({ length: n }, (_, i) => { const a = ((turn + (i * 360) / n) * Math.PI) / 180; return [50 + r(i) * Math.cos(a), 50 + r(i) * Math.sin(a)] })
/** A closed shape with softened corners. */
function soft(ps: P[], k: number) {
  const mid = (a: P, b: P, t: number) => `${(a[0] + (b[0] - a[0]) * t).toFixed(1)},${(a[1] + (b[1] - a[1]) * t).toFixed(1)}`
  return ps.map((p, i) => { const a = ps[(i + ps.length - 1) % ps.length], b = ps[(i + 1) % ps.length]; return `${i ? 'L' : 'M'}${mid(p, a, k)}Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${mid(p, b, k)}` }).join('') + 'Z'
}
const SHIELD: P[] = [[50, 3], [90, 15], [88, 58], [50, 97], [12, 58], [10, 15]]
const ART: Record<ChallengeKind, { d: string; hue: string; I: typeof Path }> = {
  distance: { d: soft(poly(6, () => 49), 0.22), hue: 'coral', I: Path },
  steps: { d: soft(poly(24, i => (i % 2 ? 42 : 49)), 0.5), hue: 'green', I: Footprints },
  band: { d: soft(poly(4, () => 52), 0.3), hue: 'blue', I: Fire },
  active: { d: soft(poly(8, () => 49, -67.5), 0.2), hue: 'yellow', I: Lightning },
  five: { d: soft(SHIELD, 0.22), hue: 'aqua', I: Timer },
  long: { d: soft(SHIELD, 0.22), hue: 'blue', I: Mountains },
  day: { d: soft(poly(16, i => (i % 2 ? 38 : 50)), 0.34), hue: 'pink', I: SunHorizon },
  gym: { d: soft(poly(5, () => 50), 0.24), hue: 'yellow', I: Barbell },
}
/** The badge fills with colour from the bottom as you get closer. */
export function MedalArt({ kind, part, size = 92 }: { kind: ChallengeKind; part: number; size?: number }) {
  const id = useId(), a = ART[kind], p = Math.min(1, Math.max(0, part)), full = p >= 1
  return <span className={`medal ${full ? 'got' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
    <svg viewBox="0 0 100 100" width={size} height={size}><defs><clipPath id={id}><path d={a.d} /></clipPath></defs>
      <path d={a.d} fill="var(--soft)" /><g clipPath={`url(#${id})`}><rect y={100 - p * 100} width="100" height={p * 100} fill={`var(--${a.hue})`} />{full && <path d="M-10 62 78 -14 100 -14 100 6 12 82Z" fill="#fff" opacity=".22" />}</g>
      <path d={a.d} fill="none" stroke={full ? `var(--${a.hue}-mark)` : 'var(--rail)'} strokeWidth="2.5" />{full && <path d={a.d} fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2.5" transform="translate(8 8) scale(.84)" />}</svg>
    <a.I size={size * 0.38} />{!full && p > 0.31 && <a.I size={size * 0.38} className="lit" style={{ clipPath: `inset(${Math.max(0, ((0.69 - p) / 0.38) * 100)}% 0 0 0)` }} />}</span>
}
