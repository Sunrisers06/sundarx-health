import fs from 'node:fs'
if (fs.existsSync('.env')) process.loadEnvFile('.env')
const e = process.env

/**
 * Who may see real data:
 *  local  - LOCAL_OPEN=1, answers only on this computer
 *  signin - online, Google sign-in, one allowed account
 *  sample - anything else. Real data is never served without one of the two above.
 */
export type Mode = 'local' | 'signin' | 'sample'
export const firebase = {
  projectId: e.FIREBASE_PROJECT_ID ?? '', apiKey: e.FIREBASE_API_KEY ?? '',
  authDomain: e.FIREBASE_AUTH_DOMAIN || `${e.FIREBASE_PROJECT_ID ?? ''}.firebaseapp.com`, appId: e.FIREBASE_APP_ID ?? '',
}
export const ownerEmail = (e.OWNER_EMAIL ?? '').trim().toLowerCase()
export const databaseId = e.FIRESTORE_DATABASE_ID || '(default)'
export const garminKey = (e.GARMIN_PERSONAL_API_KEY ?? '').trim()
/** Lets an outside clock ask for the reminders to be sent. Shorter ones are ignored. */
export const remindSecret = (e.REMIND_SECRET ?? '').trim().length >= 24 ? e.REMIND_SECRET!.trim() : ''
const onCloud = !!e.K_SERVICE // set by Cloud Run
export const mode: Mode =
  e.DATA_MODE === 'sample' ? 'sample'
  : e.LOCAL_OPEN === '1' && !onCloud ? (garminKey ? 'local' : 'sample')
  : firebase.projectId && firebase.apiKey && ownerEmail ? 'signin'
  : 'sample'
export const host = mode === 'local' ? '127.0.0.1' : e.HOST || '0.0.0.0'
export const port = Number(e.PORT) || 3000
