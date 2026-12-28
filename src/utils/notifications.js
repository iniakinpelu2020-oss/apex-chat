// Browser Notification API + Service Worker registration helper

let swRegistration = null

export async function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js')
    return swRegistration
  } catch {
    return null
  }
}

export function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

export async function requestNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  try {
    return await Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

export function showLocalNotification({ title, body, chatId, tag }) {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission !== 'granted') return

  const options = {
    body,
    tag: tag || chatId || 'apex-chat',
    renotify: true,
    data: { chatId },
  }

  if (swRegistration?.showNotification) {
    swRegistration.showNotification(title, options).catch(() => {
      try {
        new Notification(title, options)
      } catch {
        // Ignore blocked notifications
      }
    })
  } else {
    try {
      const n = new Notification(title, options)
      n.onclick = () => {
        window.focus()
        if (chatId) {
          window.dispatchEvent(new CustomEvent('apex:open-chat', { detail: { chatId } }))
        }
        n.close()
      }
    } catch {
      // Ignore blocked notifications
    }
  }
}
