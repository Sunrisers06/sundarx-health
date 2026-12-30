import type { Store } from './store.ts'
export interface Device { endpoint: string; p256dh: string; auth: string; tz: string }
export interface PushDoc { devices: Device[]; origin?: string }
/** Devices that get reminders. */
export const devices = async (s: Store): Promise<PushDoc> => (await s.get<PushDoc>('push')) ?? { devices: [] }
export async function addDevice(s: Store, d: Device, origin?: string) {
  const p = await devices(s), all = [...p.devices.filter(x => x.endpoint !== d.endpoint), d].slice(-10)
  await s.put('push', { devices: all, origin: origin?.startsWith('https://') ? origin : p.origin })
  return all.length
}
export async function dropDevice(s: Store, endpoint: string) {
  const p = await devices(s), left = p.devices.filter(x => x.endpoint !== endpoint)
  if (left.length < p.devices.length) await s.put('push', { ...p, devices: left })
  return left.length
}
