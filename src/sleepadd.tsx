import { useState } from 'react'
import { Plus, Trash, WarningCircle } from '@phosphor-icons/react'
import { addDays, short } from '../shared/dates.ts'
import { hm } from '../shared/recovery.ts'
import { meets, sleepOf, sleepWrong, type Slept } from '../shared/track.ts'
import { useApp } from './store.tsx'
import { Btn, Calendar, IconBtn, Modal } from './ui.tsx'
import { dateLong } from './statcharts.tsx'
import { uid } from './format.ts'

const at24 = (min: number) => { const m = ((min % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

/** The times you wrote down yourself, each with a button to delete it. */
export function SleptList({ list, days }: { list: Slept[]; days?: boolean }) {
  const { update } = useApp()
  return <ul className="sleptlist">{list.map(x => <li key={x.id}><span>{days && `${dateLong(x.d)}, `}{at24(x.bed)} to {at24(x.up)}</span><b>{hm((x.up - x.bed) * 60)}</b><IconBtn label={`Delete sleep of ${short(x.d)}, ${at24(x.bed)} to ${at24(x.up)}`} onClick={() => update('Sleep time deleted', a => { a.sleeps = (a.sleeps ?? []).filter(v => v.id !== x.id) })}><Trash /></IconBtn></li>)}</ul>
}

/** Write down sleep the watch missed, by day or by night. A day can hold several. */
export function SleepSheet({ d: first, onClose }: { d?: string; onClose: () => void }) {
  const { state, watch, today, update } = useApp(), mine = state.sleeps ?? [], before = mine.at(-1), oldest = watch[0]?.d ?? '', min = oldest && oldest < addDays(today, -60) ? oldest : addDays(today, -60)
  const [d, setD] = useState(first ?? today), [from, setFrom] = useState(before ? at24(before.bed) : '23:00'), [to, setTo] = useState(before ? at24(before.up) : '06:00'), [pick, setPick] = useState(false), [tried, setTried] = useState(false)
  const now = new Date(), t = sleepOf(d, from, to), wrong = sleepWrong(mine, t, today, now.getHours() * 60 + now.getMinutes()), day = watch.find(x => x.d === d), clash = !!t && !!day?.sleep && meets(day, t), own = mine.filter(x => x.d === d)
  const save = () => {
    if (!t || wrong) { setTried(true); return }
    update(`${hm((t.up - t.bed) * 60)} of sleep added for ${short(d)}`, a => { a.sleeps = [...(a.sleeps ?? []), { ...t, id: uid(), ...(clash ? { over: true as const } : {}) }] }); onClose()
  }
  return <Modal title="Add sleep" onClose={onClose} foot={<Btn kind="main" onClick={save}>Save sleep</Btn>}>
    <div className="field"><div><b>{d === today ? 'Woke up today' : `Woke up on ${dateLong(d)}`}</b><small>The day you woke up</small></div><Btn onClick={() => setPick(!pick)}>{pick ? 'Close' : 'Another day'}</Btn></div>
    {pick && <Calendar from={d} min={min} max={today} years mark={new Set(mine.map(x => x.d))} onPick={x => { setD(x); setPick(false) }} />}
    <div className="sleptimes"><label className="field col"><b>Fell asleep</b><input type="time" className="input" value={from} onChange={e => { setFrom(e.target.value); setTried(true) }} /></label><label className="field col"><b>Woke up</b><input type="time" className="input" value={to} onChange={e => { setTo(e.target.value); setTried(true) }} /></label></div>
    {t && <p className="sleptsum" aria-live="polite"><b>{hm((t.up - t.bed) * 60)}</b><span className="muted">{t.bed < 0 ? `asleep from the evening of ${short(addDays(d, -1))}` : `asleep and awake on ${short(d)}`}</span></p>}
    {wrong && tried && <p className="warnline" role="alert"><WarningCircle />{wrong}</p>}
    {!wrong && !!day?.sleep && <p className="small muted">{clash ? `Your watch recorded ${hm(day.sleep)} for this time. If you save, your own time is used instead, and the sleep score and stages of this day go.` : `Your watch recorded ${hm(day.sleep)} this day. This is added to it.`}</p>}
    {!!day?.nap && <p className="small muted">Your watch recorded a nap of {hm(day.nap)} this day. Naps are not part of your sleep time. Add it here only if you want it to count.</p>}
    {own.length > 0 && <><h3 className="slepth">Already added for this day</h3><SleptList list={own} /></>}
    <p className="small muted">You can add more than one sleep for a day.</p>
  </Modal>
}
export function AddSleep() {
  const [open, setOpen] = useState(false)
  return <><Btn onClick={() => setOpen(true)}><Plus weight="bold" />Add sleep</Btn>{open && <SleepSheet onClose={() => setOpen(false)} />}</>
}
