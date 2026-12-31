import { ArrowDown, ArrowUp } from '@phosphor-icons/react'
import type { Settings } from '../shared/types.ts'
import { useApp } from './store.tsx'
import { Btn, Modal, Switch } from './ui.tsx'

export const BLOCKS = [['quote', 'Quote of the day'], ['scores', 'Your scores', 'fitness, VO₂ max and sleep, past 4 weeks'], ['day', 'Your day', 'session, activity and recovery'], ['score', 'Run score', 'on days with a run'], ['week', 'This week', 'planned and done'], ['health', 'Health numbers'], ['weight', 'Weight goal'], ['map', 'Year map', 'every active day of the year'], ['share', 'Picture to share']] as const
export type Block = (typeof BLOCKS)[number][0]
export const TILES = [['steps', 'Steps'], ['sleep', 'Sleep'], ['battery', 'Body Battery'], ['stress', 'Stress'], ['rhr', 'Resting heart rate'], ['hrv', 'HRV']] as const
const OFF = ['weight', 'map']
/** Your order, with blocks added by a newer version put in at their usual place. */
export function homeOf(s: Settings): { order: Block[]; off: Set<string> } {
  const all = BLOCKS.map(b => b[0]), mine = (s.home?.order ?? []).filter((x): x is Block => all.includes(x as Block)), order = [...new Set(mine)]
  if (mine.length) all.forEach((x, i) => { if (!order.includes(x)) order.splice(i ? order.indexOf(all[i - 1]) + 1 : 0, 0, x) })
  return { order: mine.length ? order : all, off: new Set(s.home?.off ?? OFF) }
}
export function HomeSheet({ onClose }: { onClose: () => void }) {
  const { state, update } = useApp(), { order, off } = homeOf(state.settings), save = (o: Block[], x: Set<string>) => update('', s => { s.settings.home = { order: o, off: [...x] } })
  const move = (i: number, by: number) => { const o = [...order]; [o[i], o[i + by]] = [o[i + by], o[i]]; save(o, off) }, flip = (id: string, on: boolean) => { const x = new Set(off); if (on) x.delete(id); else x.add(id); save(order, x) }
  return <Modal title="Your home page" onClose={onClose} foot={<><Btn onClick={() => update('Home page is back to normal', s => { delete s.settings.home })} disabled={!state.settings.home}>Reset</Btn><Btn kind="main" onClick={onClose}>Done</Btn></>}>
    <ul className="homelist">{order.map((id, i) => { const b = BLOCKS.find(x => x[0] === id)!; return <li key={id} className={off.has(id) ? 'off' : ''}><span className="moves"><button type="button" aria-label={`Move ${b[1]} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp weight="bold" /></button><button type="button" aria-label={`Move ${b[1]} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)}><ArrowDown weight="bold" /></button></span><div><b>{b[1]}</b>{b[2] && <small>{b[2]}</small>}</div>{id !== 'day' && <Switch label={b[1]} on={!off.has(id)} onChange={v => flip(id, v)} />}</li> })}</ul>
    <div className="field col"><b>Health numbers to show</b><div className="chips">{TILES.map(([id, name]) => <button type="button" key={id} aria-pressed={!off.has(id)} onClick={() => flip(id, off.has(id))}>{name}</button>)}</div></div>
  </Modal>
}
