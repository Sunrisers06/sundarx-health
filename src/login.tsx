import { useState, type FormEvent } from 'react'
import { Eye, EyeSlash } from '@phosphor-icons/react'
import { DATA_REPO, door } from './api.ts'

const [owner, name] = DATA_REPO.split('/')
const make = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'SundarX Health', description: `Opens ${name} on my devices`, target_name: owner, expires_in: '366', contents: 'write', actions: 'write' })}`

/** The only page anyone sees before logging in. It holds no data, not even made-up numbers. */
export function Login({ why, onOpen }: { why?: string | null; onOpen: () => void }) {
  const [key, setKey] = useState(''), [busy, setBusy] = useState(false), [seen, setSeen] = useState(false), [err, setErr] = useState(why ?? null)
  const go = (e: FormEvent) => {
    e.preventDefault(); if (!key.trim()) return setErr('Paste your key first.')
    setBusy(true); setErr(null); door!.open(key).then(onOpen, x => { setErr((x as Error).message); setBusy(false) })
  }
  return <main className="login">
    <svg className="login-scene" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs><linearGradient id="lsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--sky2)" /><stop offset="1" stopColor="var(--sky1)" /></linearGradient></defs>
      <rect width="1200" height="800" fill="url(#lsky)" />
      <circle cx="810" cy="410" r="92" fill="var(--sun)" />
      <path d="M0 520 170 420 300 480 470 350 640 470 780 400 960 490 1090 430 1200 480V800H0Z" fill="var(--far)" />
      <path d="M0 590Q200 490 420 560T820 540 1200 570V800H0Z" fill="var(--mid)" />
      <path d="M0 670Q260 560 560 640T1200 610V800H0Z" fill="var(--hill1)" />
      <path d="M0 740Q340 650 700 710T1200 690V800H0Z" fill="var(--hill2)" />
      <path className="login-road" pathLength="1" d="M400 800C470 740 760 752 730 706 706 670 510 676 540 636 562 606 690 606 716 578 734 558 700 548 716 536" fill="none" stroke="var(--coral-mark)" strokeWidth="9" strokeLinecap="round" />
    </svg>
    <form className="login-card" onSubmit={go}>
      <h1><i className="wordmark" role="img" aria-label="SundarX Health" /></h1>
      <p>This app is private. Log in with your key.</p>
      {/* the name lets your password manager keep the key and fill it in on your other devices */}
      <input type="text" name="username" autoComplete="username" value="SundarX Health" readOnly hidden />
      <div className="login-field"><input className="login-key" type={seen ? 'text' : 'password'} name="password" autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Your key" placeholder="Paste your key" value={key} onChange={e => setKey(e.target.value)} disabled={busy} />
        <button type="button" aria-label={seen ? 'Hide the key' : 'Show the key'} onClick={() => setSeen(!seen)}>{seen ? <EyeSlash size={20} /> : <Eye size={20} />}</button></div>
      <button type="submit" className="login-go" disabled={busy}>{busy ? 'Opening' : 'Log in'}</button>
      <p className="login-note" role="status">{err}</p>
      <a href={make} target="_blank" rel="noreferrer">Make a key on GitHub</a>
    </form>
  </main>
}
