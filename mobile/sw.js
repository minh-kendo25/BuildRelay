self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('BuildRelay', {
      body: event.data?.text() || 'Dự án có cập nhật',
      icon: '/icon.png',
      tag: 'buildrelay',
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/mobile/'))
})
