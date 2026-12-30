import { useMemo, useState } from 'react'
import { ArrowsClockwise, DownloadSimple, Key, User, Heart } from '@phosphor-icons/react'
import { addDays, diffDays, MONTHS, short } from '../../shared/dates.ts'
import { adjustmentEvidence } from '../../shared/maf.ts'
import { useApp } from '../store.tsx'
import { Btn, Calendar, Card, cx, Modal, Stepper, Tabs } from '../ui.tsx'
import { ago, int } from '../format.ts'
import { PageHead } from '../head.tsx'
import { RemindCard } from '../remind.tsx'

const ADJ = [[-5, 'Coming back', 'Training was on and off, or you were injured or often ill'], [0, 'Steady', 'About four runs a week, for up to two years, without problems'], [5, 'Progressing', 'More than two years of steady training, and still improving']] as const
export function SettingsPage(_: { arg: string }) {
  const { state, data, runs, today, update, sync, syncing, error, mode, ceil } = useApp(), s = state.settings, [name, setName] = useState(s.name || data.profile.fullName || ''), [exp, setExp] = useState(false)
  const ev = useMemo(() => adjustmentEvidence(runs, today), [runs, today]), top = Math.max(16, ...ev.months.map(m => m.runs)), left = s.keyExpires ? diffDays(today, s.keyExpires) : null
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported: today, state, activities: data.activities, days: data.days })], { type: 'application/json' })); a.download = `sundarx-health-${today}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  return <><PageHead title="Settings" /><div className="settings">
    <Card title="Your heart-rate ceiling" icon={<Heart />} className="wide"><div className="ceil"><p className="hero">{ceil}<span>bpm</span></p><p className="muted">180 − {s.age}{s.adj ? (s.adj > 0 ? ' + 5' : ' − 5') : ''}. Run between {ceil - 10} and {ceil}.</p></div>
      <div className="field"><div><b>Age</b>{data.profile.age && data.profile.age !== s.age && <small>Garmin says {data.profile.age}. <button type="button" className="link" onClick={() => update(`Age is now ${data.profile.age}`, a => { a.settings.age = data.profile.age! })}>Use {data.profile.age}</button></small>}</div><Stepper label="age" value={s.age} onChange={v => update('', a => { a.settings.age = v })} min={16} max={95} /></div>
      <div className="adjs" role="group" aria-label="Training history">{ADJ.map(([v, n, d]) => <button type="button" key={v} aria-pressed={s.adj === v} onClick={() => update(`Ceiling is now ${180 - s.age + v} bpm`, a => { a.settings.adj = v })}><b>{180 - s.age + v}<small>bpm</small></b><strong>{n}</strong><span>{d}</span>{ev.suggests === v && runs.length > 0 && <em>Closest to your history</em>}</button>)}</div>
      <div className="evidence"><p><b>{ev.steady} of 24 months</b> had 16 runs or more</p><div>{ev.months.map((m, i) => <i key={i} className={cx(m.runs >= 16 && 'on')} style={{ height: `${Math.max(4, (m.runs / top) * 100)}%` }} data-tip={`${m.runs} runs, ${int(m.km)} km\n${MONTHS[Number(addDays(today, -30 * (23 - i)).slice(5, 7)) - 1]} ${addDays(today, -30 * (23 - i)).slice(0, 4)}`} />)}</div></div>
      <p className="small muted">These are Maffetone's three categories. If you had a serious illness or take regular medication, his advice is a lower ceiling; ask your doctor.</p></Card>
    <Card title="You" icon={<User />}><label className="field col"><b>Name</b><input className="input" maxLength={60} value={name} onChange={e => setName(e.target.value)} onBlur={() => name.trim() !== s.name && update('Name saved', a => { a.settings.name = name.trim() })} /></label><div className="field"><div><b>Sleep goal</b><small>Weekly tasks climb toward it in half-hour steps</small></div><Stepper label="sleep goal" value={s.sleepGoal} onChange={v => update('', a => { a.settings.sleepGoal = v })} step={0.5} min={5} max={10} unit="h" /></div><div className="field"><b>Theme</b><Tabs label="Theme" value={s.theme} onChange={v => update('', a => { a.settings.theme = v })} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']]} /></div></Card>
    <Card title="Garmin" icon={<Key />}>{mode === 'sample' ? <p>This is sample data. Add your Garmin key to the server to see your own.</p> : <><div className="field"><div><b>{int(data.activities.length)} activities, {int(data.days.length)} days</b><small>{error ?? `Updated ${ago(data.lastSync)}`}</small></div><Btn onClick={sync} disabled={!!syncing}><ArrowsClockwise weight="bold" className={syncing ? 'turn' : ''} />{syncing ? 'Syncing' : 'Sync now'}</Btn></div>
      <div className="field"><div><b>Key expires</b><small>{s.keyExpires ? `${short(s.keyExpires)} ${s.keyExpires.slice(0, 4)}, ${left! < 0 ? 'expired' : `${left} days left`}` : 'Garmin does not tell the app. Set the date you chose and you get a reminder two weeks before.'}</small></div><Btn onClick={() => setExp(true)}>{s.keyExpires ? 'Change date' : 'Set date'}</Btn></div></>}
      <div className="field"><div><b>Your data</b><small>Runs, health days, plan, gym and rewards in one file</small></div><Btn onClick={save}><DownloadSimple weight="bold" />Export</Btn></div></Card>
    <RemindCard />
    {exp && <Modal title="When does your key expire?" onClose={() => setExp(false)}><Calendar from={s.keyExpires || addDays(today, 90)} min={today} max={addDays(today, 366)} onPick={d => { update('Reminder set', a => { a.settings.keyExpires = d }); setExp(false) }} /></Modal>}
  </div></>
}
