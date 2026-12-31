import { useEffect, useState } from 'react'
import { BellRinging, WarningCircle } from '@phosphor-icons/react'
import { api, type PushInfo } from './api.ts'
import { useApp } from './store.tsx'
import { Btn, Card, Switch } from './ui.tsx'

const TIMES = { morning: ['Morning', "Today's run, or a day off", '07:00'], evening: ['Evening', 'Wear your watch tonight. On Sunday: your week is ready', '21:30'] } as const
type Slot = keyof typeof TIMES
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const able = () => isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const bytes = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const sameKey = (sub: PushSubscription, key: string) => { const a = sub.options.applicationServerKey; return !a || String([...new Uint8Array(a)]) === String([...bytes(key)]) }

/** Reminders on this device. The times are shared by all your devices. */
export function RemindCard() {
  const { mode, state, update, say } = useApp(), r = state.settings.remind
  const [info, setInfo] = useState<PushInfo | null>(null), [sub, setSub] = useState<PushSubscription | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [denied, setDenied] = useState(() => 'Notification' in window && Notification.permission === 'denied')
  useEffect(() => {
    if (mode === 'sample' || !able()) return
    let live = true
    void (async () => {
      const i = await api.push(), have = await (await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL))?.pushManager.getSubscription() ?? null, good = have && Notification.permission === 'granted' && sameKey(have, i.key) ? have : null
      if (good) i.devices = (await api.pushOn(good.toJSON(), zone())).devices // keeps the address and the time zone fresh
      if (live) { setInfo(i); setSub(good) }
    })().catch(e => { if (live) setErr((e as Error).message) })
    return () => { live = false }
  }, [mode])

  const run = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f() } catch (e) { setErr((e as Error).name === 'AbortError' ? 'Your browser could not reach its message service. Check that notifications are allowed in the browser and try again.' : (e as Error).message) } setBusy(false) }
  const on = () => run(async () => {
    const ok = await Notification.requestPermission(); setDenied(ok === 'denied')
    if (ok !== 'granted') return
    const i = await api.push(); await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`); const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription()
    if (old && !sameKey(old, i.key)) await old.unsubscribe()
    const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(i.key) })
    try { i.devices = (await api.pushOn(s.toJSON(), zone())).devices } catch (e) { await s.unsubscribe(); throw e }
    setInfo(i); setSub(s)
    if (!r) update('', a => { a.settings.remind = { morning: TIMES.morning[2], evening: TIMES.evening[2] } })
    say('Reminders are on for this device')
  })
  const off = () => run(async () => { const e = sub!.endpoint; await sub!.unsubscribe(); setSub(null); const { devices } = await api.pushOff(e); setInfo(i => i && { ...i, devices }); say('Reminders are off for this device') })
  const test = () => run(async () => { const x = await api.pushTest(sub!.endpoint); if (x.sent) say('Sent. It should appear in a few seconds'); else setErr('The message did not get through. Turn reminders off and on again.') })
  const set = (k: Slot, v: string | undefined) => update('', a => { const n = { ...a.settings.remind }; if (v) n[k] = v; else delete n[k]; a.settings.remind = n })

  const phone = apple() && !installed(), others = (info?.devices ?? 0) - (sub ? 1 : 0)
  const why = mode === 'sample' ? 'This is sample data. Reminders work once the app shows your own data.'
    : phone ? 'On an iPhone or iPad, first open the Share menu and tap Add to Home Screen. Then open the app from there and turn reminders on.'
    : !able() ? 'This browser cannot show reminders. Try Chrome, Edge, Firefox or Safari, and open the app over https.'
    : denied ? 'Your browser blocks notifications from this app. Allow them in the site settings, next to the address, then load the page again.' : null
  return <Card title="Reminders" icon={<BellRinging />}>
    {why ? <p className="muted">{why}</p> : <>
      <div className="field"><div><b>{sub ? 'On for this device' : 'Off for this device'}</b><small>{others > 0 ? `On for ${others} other ${others === 1 ? 'device' : 'devices'}` : 'Your run in the morning, your watch in the evening'}</small></div>{sub ? <Btn onClick={off} disabled={busy}>Turn off</Btn> : <Btn kind="main" onClick={on} disabled={busy || !info}>Turn on</Btn>}</div>
      {sub && <>{(Object.keys(TIMES) as Slot[]).map(k => <Time key={k} k={k} value={r?.[k]} onSet={v => set(k, v)} />)}
        {mode === 'online' ? <p className="small muted foot">Away from your computer, reminders are sent once a day at about 7:00: a morning one set between 5:00 and 7:00 arrives then. Evening ones come only while the app runs on your computer.</p> : <div className="row"><Btn onClick={test} disabled={busy}>Send a test</Btn></div>}</>}
      {err && <p className="warnline" role="alert"><WarningCircle />{err}</p>}
    </>}
    {mode === 'local' && !why && <p className="small muted foot">On this computer, reminders come while the app is running. On your phone, turn them on in the online app.</p>}
  </Card>
}
function Time({ k, value, onSet }: { k: Slot; value?: string; onSet: (v: string | undefined) => void }) {
  const [name, what, first] = TIMES[k], [t, setT] = useState(value ?? first)
  useEffect(() => { if (value) setT(value) }, [value])
  const save = () => { if (/^\d\d:\d\d$/.test(t)) { if (value && t !== value) onSet(t) } else setT(value ?? first) }
  return <div className="field"><div><b>{name}</b><small>{what}</small></div><div className="row tight"><input type="time" className="input" style={{ width: 128, padding: '0 10px' }} aria-label={`${name} time`} value={t} disabled={!value} onChange={e => setT(e.target.value)} onBlur={save} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /><Switch label={`${name} reminder`} on={!!value} onChange={v => onSet(v ? t || first : undefined)} /></div></div>
}
