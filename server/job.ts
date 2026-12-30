import fs from 'node:fs'
import { clockIn } from '../shared/remind.ts'
import { firestoreStore, remember, StoreError } from '../shared/store.ts'
import { garminKey } from './config.ts'
import { GarminError } from './garmin.ts'
import { pass, protect, readAccount, readOwners, rulesFor } from './google.ts'
import { prepare, remind } from './push.ts'
import { syncOn } from './sync.ts'

/* Runs on GitHub every quarter of an hour: Garmin to the private storage, then reminders.
   Its log is public, so it never prints numbers, names, dates or addresses. */
const owners = readOwners(process.env.OWNER_EMAIL, process.env.OWNER_EMAIL_2), text = process.env.FIREBASE_SERVICE_ACCOUNT ?? ''
const missing = [!garminKey && 'GARMIN_PERSONAL_API_KEY', !owners.length && 'OWNER_EMAIL', !text && 'FIREBASE_SERVICE_ACCOUNT'].filter(Boolean)
const end = Date.now() + 40 * 60_000

async function main() {
  if (missing.length) return console.log(`Not set up yet. Missing GitHub secrets: ${missing.join(', ')}`)
  const account = readAccount(text)
  if (!account) throw new Error('FIREBASE_SERVICE_ACCOUNT is not the whole key file. Paste all of it, from { to }.')
  const token = pass(account)
  if (await protect(account.project_id, rulesFor(fs.readFileSync('firestore.rules', 'utf8'), owners), token)) console.log('Storage rules updated')
  const s = remember(firestoreStore(account.project_id, token)), day = async () => clockIn(await s.get<string>('zone') ?? 'UTC', new Date()).day
  await prepare(s)
  let trouble: string | null = null
  try {
    for (let last = '', first = true; Date.now() < end; first = false) {
      const p = await syncOn(s, await day(), first ? 5_000 : 45 * 60_000)
      if (p.step !== last) console.log({ activities: 'Reading activities', health: 'Reading health days', runs: 'Reading run files', done: 'Up to date' }[last = p.step])
      if (p.step === 'done') break
    }
  } catch (e) {
    if (!(e instanceof GarminError)) throw e
    // The page shows this. The job itself does not fail, or GitHub would send an email every quarter of an hour.
    trouble = e.message; console.log(`::warning::${e.message}`)
  }
  if (await s.get('trouble') !== trouble) await s.put('trouble', trouble)
  await remind(s)
}
main().catch(e => {
  console.log(`::error::${e instanceof StoreError || (e instanceof Error && /^(Google|FIREBASE|OWNER|firestore)/.test(e.message)) ? e.message : `The update stopped (${(e as Error)?.name ?? 'error'}).`}`)
  process.exitCode = 1
})
