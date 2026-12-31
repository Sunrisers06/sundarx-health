import { clockIn } from '../shared/remind.ts'
import { garminKey } from './config.ts'
import { fileStore } from './files.ts'
import { GarminError } from './garmin.ts'
import { prepare, remind } from './push.ts'
import { syncOn } from './sync.ts'

/* Runs on GitHub, in the private data repository: once a day at 7:00, and when you open the app or press the sync button.
   Garmin to files, then reminders. The workflow saves the files. */
const dir = process.env.DATA_REPO_DIR, end = Date.now() + 40 * 60_000
if (!dir) { console.log('Set DATA_REPO_DIR to the folder of the data repository.'); process.exit(1) }
if (!garminKey) { console.log('::error::Add the secret GARMIN_PERSONAL_API_KEY to this repository: Settings > Secrets and variables > Actions.'); process.exit(1) }

const s = fileStore(dir), day = async () => clockIn(await s.get<string>('zone') ?? 'UTC', new Date()).day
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
  // The app shows this. The job itself does not fail, or GitHub would send you an email every day.
  trouble = e.message; console.log(`::warning::${e.message}`)
}
if (await s.get('trouble') !== trouble) await s.put('trouble', trouble)
await remind(s)
