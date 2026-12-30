import type { NextFunction, Request, Response } from 'express'
import { mode } from './config.ts'

export function guard(req: Request, res: Response, next: NextFunction) {
  // Another website must not be able to read this through a renamed host.
  const h = (req.headers.host ?? '').replace(/:\d+$/, '')
  if (!['localhost', '127.0.0.1'].includes(h)) return void res.status(403).json({ error: 'This app answers only on this computer.' })
  if (mode === 'sample') return void res.status(403).json({ error: 'Sample mode has no real data.' })
  next()
}
