import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, CheckCircle, Pause, Play, SkipForward, X } from '@phosphor-icons/react'
import type { GymSession, GymSet } from '../shared/types.ts'
import { exLow, type GymDay } from '../shared/gym.ts'
import { clockAt, easeSteps, keep, resume, steps, SWAP, weigh, type Going, type Step } from '../shared/workout.ts'
import { useApp } from './store.tsx'
import { useDraft, volume } from './gymday.tsx'
import { MoveArt } from './moveart.tsx'
import { Btn, cx, Stepper } from './ui.tsx'
import { int, km } from './format.ts'
import './workout.css'

const KEY = 'sx-workout', Art = memo(MoveArt)
const saved = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const store = (x: Going | null) => { try { if (x) localStorage.setItem(KEY, JSON.stringify(x)); else localStorage.removeItem(KEY) } catch { /* private window */ } }
const PART = { warm: 'Warm-up', set: 'Workout', cool: 'Cool-down', ease: 'Stretches' }
const partOf = (s?: Step) => (!s ? 'Finished' : PART[s.kind === 'set' ? 'set' : s.when]), nameOf = (s: Step) => (s.kind === 'set' ? s.m.ex : s.p.ex)
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** A soft beep and a short buzz. Browsers allow sound only after a tap, so the first tap opens it. */
function useSignal() {
  const ctx = useRef<AudioContext | null>(null)
  useEffect(() => () => { void ctx.current?.close().catch(() => {}) }, [])
  return useMemo(() => ({
    open: () => { try { ctx.current ??= new AudioContext(); if (ctx.current.state === 'suspended') void ctx.current.resume().catch(() => {}) } catch { /* no sound */ } },
    call: (high = true) => {
      try { navigator.vibrate?.(high ? [120, 80, 120] : 120) } catch { /* no buzz */ }
      const c = ctx.current; if (c?.state !== 'running') return
      const o = c.createOscillator(), v = c.createGain(), t = c.currentTime; o.frequency.value = high ? 660 : 440; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.16, t + 0.02); v.gain.exponentialRampToValueAtTime(0.001, t + 0.4); o.connect(v).connect(c.destination); o.start(t); o.stop(t + 0.42)
    },
  }), [])
}
/** Keeps the screen on while the workout is open. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, off = false
    const take = () => { if (document.visibilityState === 'visible') void navigator.wakeLock?.request('screen').then(l => { if (off) void l.release(); else lock = l }).catch(() => {}) }
    take(); document.addEventListener('visibilitychange', take)
    return () => { off = true; document.removeEventListener('visibilitychange', take); void lock?.release().catch(() => {}) }
  }, [])
}
/** The time now. Draws again four times a second while something runs. */
function useNow(on: boolean) {
  const [, set] = useState(0)
  useEffect(() => { if (!on) return; const f = () => set(Date.now()); const t = setInterval(f, 250); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) } }, [on])
  return Date.now()
}

function Player({ list, title, day, part, first, logged, onSave, onClose }: { list: Step[]; title: string; day: string; part: string; first?: GymSession; logged?: boolean; onSave?: (sets: GymSet[]) => void; onClose: () => void }) {
  const [was] = useState(() => { const v = first ? resume(saved(), day, part, first.sets) : null; return v && logged && v.id !== first!.id ? null : v }), [opened] = useState(Date.now)
  const [at, setAt] = useState(Math.min(was?.at ?? 0, list.length)), [sets, setSets] = useState(was?.sets ?? first?.sets ?? []), [did, setDid] = useState(was?.did ?? [])
  const [rest, setRest] = useState<number | null>(was?.rest && was.rest > Date.now() ? was.rest : null), [run, setRun] = useState<number | null>(null), [ran, setRan] = useState(false), [ask, setAsk] = useState(false)
  const box = useRef<HTMLDialogElement>(null), main = useRef<HTMLDivElement>(null), id = useId(), signal = useSignal(), now = useNow(run != null || rest != null)
  useAwake()
  useEffect(() => { const b = box.current!; if (!b.open) b.showModal(); return () => b.close() }, [])
  const s = list[at] as Step | undefined, x = s?.kind === 'set' ? sets[s.i] : null, done = s?.kind === 'set' && did.includes(s.i), timed = s?.kind === 'set' ? !!s.m.sec : !!s?.p.sec, each = s?.kind === 'set' ? s.m.each : s?.p.each, n = s?.kind === 'set' ? x!.reps : (s?.p.n ?? 0)
  const clock = run != null ? clockAt(n, each, run, now) : null, left = rest == null ? 0 : Math.max(0, Math.ceil((rest - now) / 1000)), spent = (was?.ms ?? 0) + Date.now() - opened
  useEffect(() => { if (first) store({ day, part, id: first.id, at, sets, did, rest, ms: (was?.ms ?? 0) + Date.now() - opened }) }, [at, sets, did, rest]) // eslint-disable-line
  useEffect(() => { main.current?.scrollTo(0, 0) }, [at, rest == null])

  const to = (i: number) => { setAt(Math.max(0, Math.min(list.length, i))); setRun(null); setRan(false); setRest(null) }
  const setDone = () => { if (s?.kind !== 'set') return; setDid(v => [...new Set([...v, s.i])]); to(at + 1); if (s.rest) setRest(Date.now() + s.rest * 1000) }
  const phase = clock?.phase
  useEffect(() => {
    if (!phase || phase === 'one') return
    signal.call(phase !== 'swap')
    if (phase === 'done') { if (s?.kind === 'prep') to(at + 1); else { setRun(null); setRan(true) } }
  }, [phase]) // eslint-disable-line
  const over = rest != null && now >= rest
  useEffect(() => { if (over) { signal.call(); setRest(null) } }, [over]) // eslint-disable-line
  /** Stopped early: the seconds you held go into the set. */
  const stop = () => { if (s?.kind === 'set' && run != null) { if (!each) { const held = Math.round((Date.now() - run) / 1000); if (held > 0 && held < n) change(s.i, { reps: held }) } setRan(true) } setRun(null) }
  const change = (i: number, v: Partial<GymSet>) => setSets(l => l.map((y, j) => (j === i ? { ...y, ...v } : y)))
  const leave = () => { store(null); onClose() }, save = () => { store(null); onSave?.(keep(sets, did, logged)); onClose() }, close = () => { if (did.length) setAsk(true); else leave() }

  const mine = keep(sets, did), resting = rest != null && !!s, side = clock ? (clock.phase === 'one' ? 'First side' : clock.phase === 'swap' ? 'Change sides' : 'Second side') : ''
  const amount = s && (s.kind === 'set' ? `${n}${s.m.sec ? ' seconds' : ' times'}${each ? ' each side' : ''}${x!.kg ? ` with ${km(x!.kg)} kg` : ''}` : `${s.p.sec ? (n >= 60 ? mmss(n) + ' min' : `${n} seconds`) : `${n} times`}${each ? ' each side' : ''}`)
  const say = ask ? 'Stop here?' : !s ? 'Finished' : resting ? `Rest. Next: ${nameOf(s)}` : `${partOf(s)}: ${nameOf(s)}${s.kind === 'set' ? `, set ${s.no} of ${s.of}` : ''}${clock ? `. ${each ? side : 'Started'}` : ran ? '. Time is up' : ''}`
  return <dialog ref={box} className="wk" aria-labelledby={id} onPointerDown={signal.open} onKeyDown={signal.open} onCancel={e => { e.preventDefault(); if (ask) setAsk(false); else close() }} onClose={() => { if (!box.current?.open) onClose() }}><div className="wk-in">
    <header className="wk-h"><button type="button" className="iconbtn" aria-label="Close" onClick={close}><X weight="bold" /></button><div><h2 id={id}>{title}</h2><p>{partOf(s)}</p></div><b>{s ? `${at + 1} of ${list.length}` : ''}</b></header>
    <div className="wk-bar" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={at}>{(['warm', 'set', 'cool', 'ease'] as const).map(k => { const of = list.flatMap((v, i) => ((v.kind === 'set' ? 'set' : v.when) === k ? [i] : [])); return of.length > 0 && <span key={k} className={k} style={{ flexGrow: of.length }}><i style={{ width: `${(of.filter(i => i < at).length / of.length) * 100}%` }} /></span> })}</div>
    <p className="wk-live" role="status">{say}</p>
    {ask ? <><div className="wk-m mid" ref={main}><h3>Stop here?</h3><p>You did {did.length} {did.length === 1 ? 'set' : 'sets'}.</p></div>
        <footer className="col"><Btn kind="main" onClick={save}>Save what you did</Btn><Btn onClick={() => setAsk(false)}>Keep going</Btn><Btn kind="line" onClick={leave}>Leave without saving</Btn></footer></>
      : !s ? <><div className="wk-m mid" ref={main}><CheckCircle size={76} weight="fill" className="wk-ok" /><h3>{!first ? 'Well done' : did.length ? 'Workout done' : 'No sets done'}</h3>
          {first ? did.length ? <><dl className="wk-sum"><div><dt>Sets</dt><dd>{mine.length}</dd></div><div><dt>Moved</dt><dd>{int(volume({ ...first, sets: mine }))}<small>kg</small></dd></div><div><dt>Time</dt><dd>{Math.max(1, Math.round(spent / 60000))}<small>min</small></dd></div></dl><p>Save it, and the next workout builds on these numbers.</p></> : <p>Nothing is saved. Go back if you want to do a set.</p> : <p>Your body can use the rest of the day to recover.</p>}</div>
        <footer><Btn onClick={() => to(at - 1)}><ArrowLeft weight="bold" />Back</Btn>{did.length ? <Btn kind="main" onClick={save}><Check weight="bold" />Save workout</Btn> : <Btn kind="main" onClick={leave}>Close</Btn>}</footer></>
      : <><div className="wk-m" ref={main}>
          <div className="wk-art"><Art ex={nameOf(s)} /></div>
          {resting ? <><div className="wk-t"><h3>Rest</h3></div><p className="wk-big" role="timer" aria-live="off">{mmss(left)}</p><p className="wk-next">Next: <b>{exLow(nameOf(s))}</b>{s.kind === 'set' && `, set ${s.no} of ${s.of}`}<br />{amount}</p></>
            : <><div className="wk-t"><h3>{nameOf(s)}</h3>{s.kind === 'set' && <span className={cx('tag', done && 'ok')}>{done ? 'Done' : `Set ${s.no} of ${s.of}`}</span>}</div>
              <p className="wk-how">{s.kind === 'set' ? s.m.how : s.p.how}</p>
              {clock ? <><p className={cx('wk-big', clock.phase === 'swap' && 'swap')} role="timer" aria-live="off">{mmss(clock.left)}</p>{each && <p className="wk-side">{side}</p>}</>
                : <p className="wk-big">{timed && n >= 60 ? mmss(n) : n}<small>{timed ? (n >= 60 ? 'min' : 'seconds') : 'times'}{each ? ' each side' : ''}</small></p>}
              {s.kind === 'set' && !clock && <div className="wk-set"><Stepper label={s.m.sec ? 'seconds' : 'repetitions'} value={x!.reps} step={s.m.sec ? 5 : 1} min={1} max={600} unit={s.m.sec ? 'sec' : each ? 'a side' : 'reps'} onChange={v => change(s.i, { reps: v })} />{!(s.m.free && !x!.kg) && <Stepper label="weight" value={x!.kg} step={2.5} max={500} unit="kg" onChange={v => setSets(l => weigh(l, s.i, v))} />}</div>}
              {s.kind === 'set' && !s.m.free && !clock && (s.m.hint || !x!.kg) && <p className="wk-hint">{s.m.hint && `${s.m.hint}. `}{!x!.kg && (s.m.start ? `First time? Try ${s.m.start}.` : 'First time? Pick a light weight.')}</p>}
              {s.kind === 'set' && s.no === 1 && !clock && <dl className="wk-tips"><div><dt>Get ready</dt><dd>{s.m.set}</dd></div><div><dt>Avoid</dt><dd>{s.m.avoid}</dd></div><div><dt>Or</dt><dd>{s.m.instead}</dd></div></dl>}
              {each && timed && !clock && !ran && <p className="wk-hint">You get {SWAP} seconds to change sides.</p>}</>}</div>
        <footer>{resting ? <><Btn onClick={() => setRest(r => (r ?? Date.now()) + 30000)}>+30 s</Btn><Btn kind="main" onClick={() => setRest(null)}><SkipForward weight="bold" />Skip rest</Btn></>
          : <><Btn disabled={!at} aria-label="Back" className="wk-back" onClick={() => to(at - 1)}><ArrowLeft weight="bold" /></Btn>
            <Btn onClick={() => { if (done) setDid(v => v.filter(i => s.kind !== 'set' || i !== s.i)); else to(at + 1) }}>{done ? 'Not done' : 'Skip'}</Btn>
            {clock ? <Btn kind="main" onClick={stop}><Pause weight="fill" />Stop</Btn> : done ? <Btn kind="main" onClick={() => to(at + 1)}>Next</Btn> : timed && !ran ? <Btn kind="main" onClick={() => setRun(Date.now())}><Play weight="fill" />Start</Btn> : s.kind === 'set' ? <Btn kind="main" onClick={setDone}><Check weight="bold" />Set done</Btn> : <Btn kind="main" onClick={() => to(at + 1)}><Check weight="bold" />Done</Btn>}</>}</footer></>}
  </div></dialog>
}

/** Takes you through a workout, from the warm-up to the last stretch, and logs the sets you did. */
export function Guide({ g, onClose }: { g: GymDay; onClose: () => void }) {
  const { state, today, update } = useApp(), draft = useDraft(), [first] = useState(() => structuredClone(draft(g, today))), [list] = useState(() => steps(g, first.sets)), [logged] = useState(() => state.gym.some(v => v.id === first.id))
  return <Player list={list} title={`${g.name} ${g.no}`} day={today} part={g.part} first={first} logged={logged} onClose={onClose} onSave={sets => { if (sets.length) update(logged ? 'Workout changed' : 'Workout logged', a => { a.gym = [...a.gym.filter(v => v.id !== first.id), { ...first, sets }] }) }} />
}
/** The easy stretches of a rest day. Nothing is logged. */
export function EaseGuide({ onClose }: { onClose: () => void }) {
  const { today } = useApp(), [list] = useState(easeSteps)
  return <Player list={list} title="Easy stretches" day={today} part="ease" onClose={onClose} />
}
