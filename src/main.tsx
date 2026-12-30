import { StrictMode, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { IconContext } from '@phosphor-icons/react'
import '@fontsource-variable/urbanist'
import './styles.css'
import { api, signIn, type Config } from './api.ts'
import { Provider } from './store.tsx'
import { Shell } from './shell.tsx'
import { Btn } from './ui.tsx'
import './review.css'
import './tracking.css'
import './yearmap.css'
import './routes.css'
import './track.css'
import './phone.css'

function Gate({ title, children }: { title: string; children?: ReactNode }) {
  return <main className="gate"><div className="gate-card"><img src="/icon.svg" width="64" height="64" alt="" /><i className="wordmark" role="img" aria-label="SundarX Health" /><h1>{title}</h1>{children}</div></main>
}
function Root() {
  const [cfg, setCfg] = useState<Config | null>(null), [err, setErr] = useState<string | null>(null)
  const [email, setEmail] = useState<string | null | undefined>(undefined), [door, setDoor] = useState<{ open: () => Promise<unknown>; close: () => Promise<void> } | null>(null)
  const boot = useCallback(() => {
    setErr(null)
    api.config().then(async c => { setCfg(c); if (c.mode === 'signin' && c.firebase) setDoor(await signIn(c.firebase, setEmail)) }).catch(e => setErr(e.message))
  }, [])
  useEffect(boot, [boot])
  if (err) return <Gate title="Cannot reach the app"><p>{err}</p><Btn kind="main" onClick={boot}>Try again</Btn></Gate>
  if (!cfg || (cfg.mode === 'signin' && email === undefined)) return <Gate title="Opening your year" />
  if (cfg.mode === 'signin' && !email) return <Gate title="Your running year"><p>Only the owner's Google account can open this.</p><Btn kind="main" disabled={!door} onClick={() => door?.open().catch(e => { if (!/popup-closed|cancelled/.test(e.code ?? '')) setErr('Google sign-in did not finish. Allow pop-ups for this page and try again.') })}>Sign in with Google</Btn></Gate>
  return <Provider mode={cfg.mode} signOut={door ? () => void door.close() : undefined}
    loading={(e, retry) => e ? <Gate title="Your data did not load"><p>{e}</p><Btn kind="main" onClick={retry}>Try again</Btn>{door && <Btn onClick={() => void door.close()}>Use another account</Btn>}</Gate> : <Gate title="Opening your year" />}>
    <Shell />
  </Provider>
}
createRoot(document.getElementById('root')!).render(<StrictMode><IconContext.Provider value={{ weight: 'fill', size: 18 }}><Root /></IconContext.Provider></StrictMode>)
