import { StrictMode, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { IconContext } from '@phosphor-icons/react'
import '@fontsource-variable/urbanist'
import './styles.css'
import { config, signIn, type Config } from './api.ts'
import { Provider } from './store.tsx'
import { Shell } from './shell.tsx'
import { Btn } from './ui.tsx'
import { Login } from './login.tsx'
import './review.css'
import './tracking.css'
import './yearmap.css'
import './routes.css'
import './track.css'
import './login.css'
import './phone.css'

function Gate({ title, children }: { title: string; children?: ReactNode }) {
  return <main className="gate"><div className="gate-card"><img src={`${import.meta.env.BASE_URL}icon.svg`} width="64" height="64" alt="" /><i className="wordmark" role="img" aria-label="SundarX Health" /><h1>{title}</h1>{children}</div></main>
}
function Root() {
  const [cfg, setCfg] = useState<Config | null>(null), [err, setErr] = useState<string | null>(null)
  const [email, setEmail] = useState<string | null | undefined>(undefined), [door, setDoor] = useState<{ open: () => Promise<unknown>; close: () => Promise<void> } | null>(null)
  const boot = useCallback(() => {
    setErr(null)
    config().then(async c => { if (c.mode === 'signin') setDoor(await signIn(setEmail)); setCfg(c) }).catch(e => setErr(e.message))
  }, [])
  useEffect(boot, [boot])
  if (err) return <Gate title="Cannot reach the app"><p>{err}</p><Btn kind="main" onClick={boot}>Try again</Btn></Gate>
  if (!cfg || (cfg.mode === 'signin' && email === undefined)) return <Gate title="Opening your year" />
  if (cfg.mode === 'locked' || (cfg.mode === 'signin' && !email)) return <Login open={door?.open} locked={cfg.mode === 'locked'} />
  // A fresh page, so nothing of your data stays in this tab's memory.
  const leave = door ? () => void door.close().then(() => location.reload()) : undefined
  return <Provider key={email ?? ''} mode={cfg.mode} signOut={leave}
    loading={(e, retry) => e?.includes('not allowed') ? <Login open={door?.open} refused={email} /> : e ? <Gate title="Your data did not load"><p>{e}</p><Btn kind="main" onClick={retry}>Try again</Btn>{door && <Btn onClick={leave}>Use another account</Btn>}</Gate> : <Gate title="Opening your year" />}>
    <Shell />
  </Provider>
}
createRoot(document.getElementById('root')!).render(<StrictMode><IconContext.Provider value={{ weight: 'fill', size: 18 }}><Root /></IconContext.Provider></StrictMode>)
