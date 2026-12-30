import express, { type NextFunction, type Request, type Response } from 'express'
import path from 'node:path'
import { host, mode, port } from './config.ts'
import { guard } from './auth.ts'
import { GarminError } from './garmin.ts'
import { load, readState, writeState } from '../shared/data.ts'
import { addDevice, dropDevice } from '../shared/devices.ts'
import { localStore } from './store.ts'
import { info, remind, test, validDevice } from './push.ts'
import { linked, mirror } from './mirror.ts'
import { catchUp, queue, stream, sync } from './sync.ts'
import type { AppState } from '../shared/types.ts'

// Started twice: point to the copy that already runs.
const running = await fetch(`http://127.0.0.1:${port}/api/config`, { signal: AbortSignal.timeout(1500) }).then(r => r.json(), () => null) as { mode?: string } | null
if (running?.mode) { console.log(`SundarX Health is already running. Open http://localhost:${port}`); process.exit(0) }

const app = express()
app.disable('x-powered-by')
app.use((_q, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' })
  next()
})
app.use('/api', (_q, res, next) => { res.set('Cache-Control', 'no-store'); next() })
app.use(express.json({ limit: '2mb' }))

/** Meets the copy on GitHub. A failure there never stops the app on this computer. */
const meetOnline = async () => queue(async () => mirror(await localStore())).then(() => null, e => { const why = /^(The data|Could not check)/.test(e.message) ? e.message as string : 'Your data on GitHub could not be reached. It is tried again at the next sync.'; console.error(why); return why })
let soon: NodeJS.Timeout | undefined
const meetSoon = () => { if (mode !== 'local' || !linked()) return; clearTimeout(soon); soon = setTimeout(() => void meetOnline(), 15_000) }

app.get('/api/config', (_q, res) => { res.json({ mode }) })
app.get('/api/data', guard, async (_q, res) => { const s = await localStore(); res.json({ data: await load(s), state: await readState(s) }) })
app.post('/api/sync', guard, async (q, res) => {
  const p = await sync(await localStore(), q.query.now === '1')
  res.json(p.step === 'done' && linked() ? { ...p, note: await meetOnline() } : p)
})
app.get('/api/stream/:id', guard, async (q, res) => {
  const id = Number(q.params.id)
  const s = Number.isSafeInteger(id) ? await stream(await localStore(), id, q.query.shape === '1') : null
  if (s) res.json(s); else res.status(404).json({ error: 'This run is not in your history.' })
})
app.put('/api/state', guard, async (q, res) => {
  const b = q.body as AppState
  if (!q.is('application/json') || typeof b?.rev !== 'number' || !b.settings || !b.plan) return void res.status(400).json({ error: 'That change could not be read.' })
  const saved = await writeState(await localStore(), b)
  if (saved) { meetSoon(); res.json(saved) }
  else res.status(409).json({ error: 'Changed in another window. The latest version is loaded now.' })
})
app.get('/api/push', guard, async (_q, res) => { res.json(await info(await localStore())) })
const json = (q: Request, res: Response, next: NextFunction) => { if (q.is('application/json')) next(); else res.status(400).json({ error: 'That request could not be read.' }) }
app.post('/api/push', guard, json, async (q, res) => {
  const d = validDevice(q.body)
  if (!d) return void res.status(400).json({ error: 'This browser uses a message service the app does not know.' })
  res.json({ devices: await addDevice(await localStore(), d, q.headers.origin) })
})
app.delete('/api/push', guard, json, async (q, res) => { res.json({ devices: await dropDevice(await localStore(), String(q.body?.endpoint ?? '')) }) })
app.post('/api/push/test', guard, json, async (q, res) => { res.json(await test(await localStore(), typeof q.body?.endpoint === 'string' ? q.body.endpoint : undefined)) })
app.use('/api', (_q, res) => { res.status(404).json({ error: 'Not found' }) })
app.use((err: Error, _q: Request, res: Response, _n: NextFunction) => {
  const status = err instanceof GarminError ? err.status : 500
  console.error(err.message)
  res.status(status === 401 ? 502 : status).json({ error: err instanceof GarminError ? err.message : 'Something failed on the server. Its log has the details.' })
})

if (process.argv[1]?.endsWith('server.js')) {
  const dist = path.resolve('dist/web')
  app.use(express.static(dist))
  app.use((_q, res) => { res.sendFile(path.join(dist, 'index.html')) })
} else {
  const { createServer } = await import('vite')
  app.use((await createServer({ server: { middlewareMode: true }, appType: 'spa' })).middlewares)
}
app.listen(port, host, (err?: Error) => {
  if (!err) {
    console.log(`SundarX Health is at http://localhost:${port} (${mode})`)
    if (mode === 'local') {
      const quiet = (e: Error) => console.error(e.message)
      localStore().then(catchUp).catch(quiet)
      let busy = false
      setInterval(() => { if (busy) return; busy = true; localStore().then(s => remind(s)).catch(quiet).finally(() => { busy = false }) }, 60_000)
    }
    return
  }
  console.error((err as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `Port ${port} is taken by another program. Close it, or set another PORT in .env.` : err.message)
  process.exit(1)
})
