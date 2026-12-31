import type { Muscle } from '../shared/gym.ts'
import { MUSCLES } from '../shared/gym.ts'
import { cx } from './ui.tsx'
import './body.css'

/** How a muscle is drawn: made for it, helping, used by a run, or repairing itself. */
export type Glow = 'main' | 'help' | 'run' | 'mend' | 'rest'
type Shapes = Partial<Record<Muscle, string[]>>

/* Every shape is the right half of the body around x = 0. The left half is its mirror image. */
const SKIN = 'M0,46 L8,46 C8,56 10,62 17,66 C26,70 34,70 42,72 C55,75 63,85 64,102 C68,118 70,134 70,148 C77,162 81,182 82,200 C87,208 88,222 83,231 C78,234 72,226 71,206 C63,190 55,168 53,150 C50,138 48,126 47,114 C46,136 40,152 38,172 C38,186 46,200 49,222 C50,260 43,294 39,316 C43,340 38,370 33,396 C33,404 41,411 41,418 L16,418 C15,408 19,402 18,394 C12,372 8,344 13,318 C6,292 3,262 1,232 L0,232 Z'
const FRONT: Shapes = {
  upperback: ['M9,60 C15,66 26,69 36,71 C27,75 17,75 8,74 Z'],
  shoulders: ['M41,74 C54,76 62,86 62,103 C56,105 50,99 46,92 C43,86 40,80 41,74 Z'],
  chest: ['M2,79 C13,75 29,75 38,79 C41,88 45,95 46,102 C39,115 19,118 2,111 Z'],
  biceps: ['M50,105 C55,107 60,107 63,106 C66,120 67,133 66,145 C61,147 57,146 55,142 C51,130 49,117 50,105 Z'],
  forearms: ['M55,150 C61,152 66,151 69,150 C75,164 79,182 79,199 C76,202 73,202 72,201 C64,186 57,167 55,150 Z'],
  abs: ['M2,115 C9,118 16,118 20,117 L20,134 L2,134 Z', 'M2,137 L20,137 L20,154 L2,154 Z', 'M2,157 L20,157 L19,174 L2,174 Z', 'M2,177 L19,177 C18,194 12,206 2,212 Z'],
  obliques: ['M23,117 C32,115 40,110 45,106 C44,130 37,150 36,172 C35,183 38,192 41,200 C33,203 27,201 22,197 C23,172 24,142 23,117 Z'],
  hips: ['M42,203 C46,208 47,215 47,224 C46,234 44,240 42,244 C38,232 35,219 33,208 Z'],
  inner: ['M3,222 C8,220 12,221 15,226 C17,244 16,264 13,284 C7,268 4,244 3,222 Z'],
  quads: ['M18,223 C22,215 27,211 31,211 C31,240 32,274 25,309 C21,312 18,311 16,307 C13,294 19,262 18,223 Z', 'M34,218 C36,232 40,244 44,250 C46,274 41,297 36,309 C33,312 30,312 28,310 C35,276 34,242 34,213 Z'],
  shins: ['M22,326 C19,344 21,366 26,386 C31,366 32,344 30,326 Z'],
  calves: ['M37,326 C41,344 37,364 32,382 C32,362 33,344 34,328 Z', 'M15,328 C12,346 15,364 20,382 C20,362 19,346 18,330 Z'],
}
const BACK: Shapes = {
  upperback: ['M1,54 L7,54 C9,64 24,69 38,72 C35,84 27,96 20,108 C13,120 6,134 1,146 Z'],
  shoulders: ['M41,74 C54,76 62,86 62,103 C56,103 49,99 44,93 C39,86 38,80 41,74 Z'],
  lats: ['M23,107 C31,100 38,99 46,103 C46,124 41,146 37,165 C26,160 13,156 4,149 C12,136 17,121 23,107 Z'],
  triceps: ['M49,104 C55,106 60,107 63,106 C67,120 68,134 67,146 C61,149 56,147 54,143 C50,130 48,117 49,104 Z'],
  forearms: FRONT.forearms!,
  lowerback: ['M1,152 C12,160 25,165 36,169 C35,181 37,190 40,198 C27,194 13,196 1,203 Z'],
  hips: ['M41,200 C45,206 47,213 48,222 C40,214 28,206 17,203 C25,198 33,197 41,200 Z'],
  glutes: ['M1,207 C14,203 33,210 47,226 C50,240 46,251 38,256 C25,260 9,258 1,250 Z'],
  hams: ['M4,261 C10,263 17,263 22,262 C24,280 23,298 20,316 C17,316 15,314 14,311 C8,296 5,279 4,261 Z', 'M25,262 C32,262 38,260 44,257 C45,277 41,296 36,313 C32,317 27,318 23,317 C27,298 27,280 25,262 Z'],
  calves: ['M14,324 C18,320 22,320 25,322 C25,342 25,364 24,384 C21,384 20,382 19,380 C12,362 9,341 14,324 Z', 'M28,322 C31,320 34,321 37,325 C42,342 37,362 31,380 C30,383 28,384 27,384 C28,364 28,342 28,322 Z'],
}

function Half({ s, glow, on }: { s: Shapes; glow: Partial<Record<Muscle, Glow>>; on?: Muscle | null }) {
  return <>{(Object.entries(s) as [Muscle, string[]][]).map(([m, ds]) => <g key={m} className={cx('mus', glow[m], on === m && 'on', on && on !== m && 'dim')} data-m={m}>{ds.map(d => <path key={d} d={d} />)}</g>)}</>
}
/** One figure. `label` says in words what the colours show. */
export function Figure({ side, glow, on, onPick, label }: { side: 'front' | 'back'; glow: Partial<Record<Muscle, Glow>>; on?: Muscle | null; onPick?: (m: Muscle) => void; label: string }) {
  const s = side === 'front' ? FRONT : BACK, at = (e: { target: EventTarget }) => (e.target as Element).closest('[data-m]')?.getAttribute('data-m') as Muscle | null
  return <svg className={cx('body', onPick && 'can')} viewBox="-94 -4 188 428" role="img" aria-label={label} onClick={onPick && (e => { const m = at(e); if (m) onPick(m) })}>
    {[1, -1].map(k => <g key={k} transform={`scale(${k} 1)`}><path className="skin" d={SKIN} /></g>)}
    <ellipse className="skin" cx="0" cy="24" rx="17.5" ry="23" />
    {[1, -1].map(k => <g key={k} transform={`scale(${k} 1)`}><Half s={s} glow={glow} on={on} /></g>)}
  </svg>
}
/** Front and back together. */
export function BodyMap({ glow, on, onPick, label, small }: { glow: Partial<Record<Muscle, Glow>>; on?: Muscle | null; onPick?: (m: Muscle) => void; label: string; small?: boolean }) {
  return <div className={cx('bodymap', small && 'small')}><figure><Figure side="front" glow={glow} on={on} onPick={onPick} label={`${label}, from the front`} />{!small && <figcaption>Front</figcaption>}</figure><figure><Figure side="back" glow={glow} on={on} onPick={onPick} label={`${label}, from the back`} />{!small && <figcaption>Back</figcaption>}</figure></div>
}
export const glowOf = (main: Muscle[], help: Muscle[]): Partial<Record<Muscle, Glow>> => ({ ...Object.fromEntries(help.map(m => [m, 'help'])), ...Object.fromEntries(main.map(m => [m, 'main'])) })
export const allMuscles = (g: Glow) => Object.fromEntries(Object.keys(MUSCLES).map(m => [m, g])) as Record<Muscle, Glow>
