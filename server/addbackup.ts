import fs from 'node:fs'
import path from 'node:path'
import { backupDays, openBackup } from './backup.ts'
import { mirror } from './mirror.ts'
import { localStore } from './store.ts'
import { saveDays } from './sync.ts'

/* npm run backup: adds what only Garmin's export has. Without a file name it takes the newest zip in the data folder. Safe to run again. */
const newest = () => fs.readdirSync('data').filter(f => /\.zip$/i.test(f)).map(f => path.join('data', f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]
const file = process.argv[2] ?? newest()
if (!file || !fs.existsSync(file)) throw new Error('No zip found. Put the export from Garmin into the data folder.')
const days = backupDays(openBackup(fs.readFileSync(file)))
if (!days.length) throw new Error('This zip has no training readiness, training load, race times or lactate threshold.')
const store = await localStore()
await saveDays(store, days)
const n = (k: 'ready' | 'load' | 'p5' | 'ltHr') => days.filter(d => d[k] != null).length
console.log(`Added from ${path.basename(file)}, ${days[0].d} to ${days.at(-1)!.d}: training readiness on ${n('ready')} days, training load on ${n('load')}, race times on ${n('p5')}, lactate threshold on ${n('ltHr')}.`)
await mirror(store).then(() => {}, () => console.log('Your private data repository gets them at the next sync.'))
