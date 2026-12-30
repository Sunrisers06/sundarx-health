import fs from 'node:fs'
if (fs.existsSync('.env')) process.loadEnvFile('.env')
const e = process.env

/** The server runs only on your own computer: your data with a key, made-up data without one. The published page has no server. */
export type Mode = 'local' | 'sample'
export const garminKey = (e.GARMIN_PERSONAL_API_KEY ?? '').trim()
export const mode: Mode = garminKey && e.LOCAL_OPEN === '1' && e.DATA_MODE !== 'sample' ? 'local' : 'sample'
export const host = '127.0.0.1'
export const port = Number(e.PORT) || 3000
