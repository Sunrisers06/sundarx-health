import { useMemo, useSyncExternalStore } from 'react'
import { COOL, EASE, moveOf, WARM, type Muscle } from '../shared/gym.ts'
import { ACTS, draw, film } from './moveposes.ts'
import './moveart.css'

const PREPS = [...WARM.lower, ...WARM.upper, ...COOL.lower, ...COOL.upper, ...EASE], STRETCH = new Set([...COOL.lower, ...COOL.upper, ...EASE].map(p => p.ex))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)')
const useCalm = () => useSyncExternalStore(f => { const m = calm(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => calm().matches, () => false)
/* Far limbs first, then the trunk, then what is near. */
const SIDE = ['thigh2', 'shin2', 'foot2', 'arm2', 'fore2', 'kit2', 'kit2a', 'kit2b', 'neck', 'trunk', 'head'], FRONT = ['thigh2', 'shin2', 'foot2', 'thigh', 'shin', 'foot', 'neck', 'trunk', 'belt', 'wide', 'head', 'arm2', 'fore2']
const LEG: Muscle[] = ['quads', 'hams', 'inner', 'calves', 'shins'], ARMS: Muscle[] = ['biceps', 'triceps', 'forearms', 'shoulders']

/** The animated figure of an exercise. `still` shows one picture without movement. */
export function MoveArt({ ex, still, className = '' }: { ex: string; still?: boolean; className?: string }) {
  const quiet = useCalm() || still, act = ACTS[ex], m = moveOf(ex), p = PREPS.find(x => x.ex === ex)
  const x = useMemo(() => {
    if (!act) return null
    const main = m?.main ?? p?.main ?? [], ms = [...(m?.help ?? []), ...main], f = film(act), geos = f.poses.map(q => draw(q, act, ms).geo), body = ms.filter(q => !LEG.includes(q) && !ARMS.includes(q))
    const rest = act.front ? [] : ['thigh', 'shin', 'foot'], keys = ['cable', 'sled', ...(act.front ? FRONT : SIDE), ...body.map(q => `m-${q}`), ...rest, ...ms.filter(q => LEG.includes(q)).map(q => `m-${q}`), 'halo', 'arm', 'fore', ...ms.filter(q => ARMS.includes(q)).map(q => `m-${q}`), 'kit', 'kita', 'kitb', 'grip', 'disc', 'plate', 'hub', 'roll', ...(act.front ? ['kit2', 'kit2a', 'kit2b'] : [])].filter(k => k === 'halo' || geos[0][k])
    const tone = (k: string) => (k.startsWith('m-') ? `mu-${k.slice(2)} ${STRETCH.has(ex) && !m ? 'long' : main.includes(k.slice(2) as Muscle) ? 'main' : 'help'}` : k)
    return { f, keys, tone, of: (k: string) => geos.map(g => (k === 'halo' ? g.arm + g.fore : g[k])) }
  }, [act, ex, m, p])
  if (!act || !x) return null
  // Without movement the figure stands in the middle of the exercise, the start position is a shadow behind it.
  const at = act.keys.length > 1 ? x.f.poses.findIndex((_, i) => x.f.times[i] >= (act.keys[0][1] + act.keys[0][2]) / x.f.sec - 1e-6) : 0, times = x.f.times.map(t => +t.toFixed(4)).join(';')
  return <svg className={`mart ${act.flat ? 'flat ' : ''}${className}`} viewBox="0 0 200 168" role="img" aria-label={`${ex}, ${quiet ? 'picture' : 'animation'}`}>
    <path className="ground" d="M8,161.5H192" />{act.back && <path className="stand" d={act.back} />}
    {x.keys.map(k => { const ds = x.of(k), moves = !quiet && ds.some(d => d !== ds[0]); return <path key={`${k}${quiet ? 's' : ''}`} className={x.tone(k)} d={ds[quiet ? at : 0]}>{moves && <animate attributeName="d" dur={`${x.f.sec.toFixed(2)}s`} repeatCount="indefinite" calcMode="linear" keyTimes={times} values={ds.join(';')} />}</path> })}
    {act.over && <path className="pad" d={act.over} />}
  </svg>
}
