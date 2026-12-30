import { createPrivateKey, sign } from 'node:crypto'

/* What the GitHub job needs from Google: a pass for the service account, and the storage rules. */
export interface Account { project_id: string; client_email: string; private_key: string }
export const readOwners = (...v: (string | undefined)[]) => [...new Set(v.join(' ').toLowerCase().split(/[\s,;]+/).filter(Boolean))]
export function readAccount(text: string): Account | null {
  try { const a = JSON.parse(text) as Account; return a.project_id && a.client_email && a.private_key ? a : null } catch { return null }
}
/** Puts your accounts into the rules file. Refuses anything that is not a plain address, so nothing else can get into the rules. */
export function rulesFor(template: string, owners: string[]) {
  if (!owners.length || !owners.every(o => /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(o))) throw new Error('OWNER_EMAIL and OWNER_EMAIL_2 must be plain email addresses.')
  const mark = "['you@example.com', 'second@example.com']"
  if (!template.includes(mark)) throw new Error('firestore.rules has no place for the accounts.')
  return template.replace(mark, () => `[${owners.map(o => `'${o}'`).join(', ')}]`)
}

export function pass(a: Account, fetcher: typeof fetch = fetch) {
  let have: { value: string; until: number } | null = null
  return async () => {
    if (have && have.until > Date.now()) return have.value
    const part = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url'), now = Math.floor(Date.now() / 1000)
    const text = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`
    const r = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${text}.${sign('sha256', Buffer.from(text), createPrivateKey(a.private_key)).toString('base64url')}` }) })
    if (!r.ok) throw new Error(`Google did not accept FIREBASE_SERVICE_ACCOUNT (${r.status}).`)
    const t = await r.json() as { access_token: string; expires_in: number }
    have = { value: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 }
    return have.value
  }
}

/** Makes sure the storage opens only for the owners. Runs before any data is written, and stops the job when it cannot. */
export async function protect(project: string, rules: string, token: () => Promise<string>, fetcher: typeof fetch = fetch) {
  const base = 'https://firebaserules.googleapis.com/v1', name = `projects/${project}/releases/cloud.firestore`
  const ask = async (path: string, method = 'GET', body?: object) => {
    const r = await fetcher(`${base}/${path}`, { method, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
    if (r.status === 404 && method === 'GET') return null
    if (!r.ok) throw new Error(`Google refused the storage rules (${r.status} on ${method}). Check that the Firestore database exists.`)
    return await r.json() as { name?: string; rulesetName?: string; source?: { files?: { content?: string }[] } }
  }
  const live = await ask(name)
  if (live?.rulesetName && (await ask(live.rulesetName))?.source?.files?.[0]?.content === rules) return false
  const made = await ask(`projects/${project}/rulesets`, 'POST', { source: { files: [{ name: 'firestore.rules', content: rules }] } })
  const release = { name, rulesetName: made!.name }
  await (live ? ask(name, 'PATCH', { release }) : ask(`projects/${project}/releases`, 'POST', release))
  return true
}
