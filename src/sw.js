import { clientsClaim } from 'workbox-core'
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching'
import { registerRoute, NavigationRoute } from 'workbox-routing'

// --- Partie PWA habituelle (ce que le plugin faisait tout seul) ---

// Le plugin remplace self.__WB_MANIFEST par la liste des fichiers de l'appli
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

// Toutes les pages de l'appli renvoient vers index.html (c'est une appli à page unique)
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// Mise à jour automatique : la nouvelle version prend la main tout de suite
self.skipWaiting()
clientsClaim()

// --- Notifications ---

// Un message push arrive : on affiche la notification
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {}
  event.waitUntil(
    self.registration.showNotification(data.title || 'AfterCoach', {
      body: data.body,
      icon: '/pwa-192x192.png',
      badge: '/favicon-64.png',
      data: { url: data.url || '/' },
    })
  )
})

// L'athlète appuie sur la notification : on ouvre (ou on ramène devant) l'appli
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) if ('focus' in w) return w.focus()
      return self.clients.openWindow(event.notification.data.url)
    })
  )
})