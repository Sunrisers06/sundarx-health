import type { NextFunction, Request, Response } from 'express'
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { firebase, mode, ownerEmail } from './config.ts'

const google = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))

export async function isOwner(token: string, keys: JWTVerifyGetKey = google, project = firebase.projectId, owner = ownerEmail) {
  if (!owner || !project) return false
  const { payload } = await jwtVerify(token, keys, { issuer: `https://securetoken.google.com/${project}`, audience: project, algorithms: ['RS256'] })
  return payload.email_verified === true && String(payload.email).toLowerCase() === owner
}
export async function guard(req: Request, res: Response, next: NextFunction) {
  if (mode === 'local') {
    // Another website must not be able to read this through a renamed host.
    const h = (req.headers.host ?? '').replace(/:\d+$/, '')
    if (!['localhost', '127.0.0.1'].includes(h)) return void res.status(403).json({ error: 'This app answers only on this computer.' })
    return next()
  }
  if (mode === 'sample') return void res.status(403).json({ error: 'Sample mode has no real data.' })
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
  if (!token) return void res.status(401).json({ error: 'Sign in to continue.' })
  try {
    if (!(await isOwner(token))) return void res.status(403).json({ error: 'This account cannot open this dashboard.' })
  } catch { return void res.status(401).json({ error: 'Your sign-in expired. Sign in again.' }) }
  res.locals.token = token
  next()
}
