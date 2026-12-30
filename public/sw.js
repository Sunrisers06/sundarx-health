// Shows reminders. It keeps no copy of your data.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('push', e => {
  let m = {}
  try { m = e.data.json() } catch { /* an empty message still shows the name */ }
  e.waitUntil(self.registration.showNotification(m.title || 'SundarX Health', { body: m.body || '', icon: 'icon-180.png', tag: m.tag || 'note', data: { url: m.url || '/' } }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = new URL((e.notification.data?.url || '/').slice(1), self.registration.scope) // the app may live in a folder
  if (url.origin !== self.location.origin) return
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0]
    if (!open) return self.clients.openWindow(url.href)
    await open.focus()
    try { await open.navigate(url.href) } catch { await self.clients.openWindow(url.href) }
  })())
})
