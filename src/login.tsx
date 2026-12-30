import { useState } from 'react'

const why = (code = '') => /popup-closed|cancelled/.test(code) ? null
  : /unauthorized-domain/.test(code) ? 'This web address is not on the Firebase list yet. Add it under Authentication > Settings > Authorized domains.'
  : /popup-blocked/.test(code) ? 'Your browser blocked the Google window. Allow pop-ups for this page and try again.'
  : /network/.test(code) ? 'No connection. Check your internet and try again.'
  : 'Google sign-in did not finish. Try again.'

/** The only page anyone sees before signing in. It holds no data, not even made-up numbers. */
export function Login({ open, locked, refused }: { open?: () => Promise<unknown>; locked?: boolean; refused?: string | null }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const go = () => { if (!open) return; setBusy(true); setErr(null); open().catch(e => setErr(why(e?.code))).finally(() => setBusy(false)) }
  const note = err ?? (locked ? 'Google sign-in is not set up yet.' : refused ? `${refused} cannot open this app. Choose your own account.` : null)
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
    <div className="login-card">
      <h1><i className="wordmark" role="img" aria-label="SundarX Health" /></h1>
      <p>This app is private. Sign in with your Google account to open it.</p>
      <button type="button" className="google" onClick={go} disabled={!open || busy}>
        <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
        {busy ? 'Waiting for Google' : refused ? 'Use another account' : 'Sign in with Google'}</button>
      <p className="login-note" role="status">{note}</p>
    </div>
  </main>
}
