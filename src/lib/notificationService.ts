// ==============================================================================
// Native Web Notification Service for Desktop & Mobile Alerts
// Works out-of-the-box in background tabs with zero third-party dependencies
// ==============================================================================

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isBrowserNotificationSupported()) return 'unsupported';

  try {
    const permission = await Notification.requestPermission();
    if (typeof window !== 'undefined') {
      localStorage.setItem('campus_pref_browser_notifs', permission === 'granted' ? 'true' : 'false');
    }
    return permission;
  } catch (err) {
    console.error('Failed to request notification permission:', err);
    return 'denied';
  }
}

export interface BrowserNotificationOptions {
  title: string;
  body: string;
  icon?: string;
  url?: string;
  tag?: string;
}

export function showBrowserNotification({
  title,
  body,
  icon = '/icons/icon-192x192.png',
  url,
  tag,
}: BrowserNotificationOptions) {
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }

  // Check user preference
  const isEnabled = localStorage.getItem('campus_pref_browser_notifs') !== 'false';
  if (!isEnabled) return;

  try {
    const notification = new Notification(title, {
      body,
      icon,
      tag: tag || title,
      badge: icon,
    });

    if (url) {
      notification.onclick = (e) => {
        e.preventDefault();
        window.focus();
        window.location.assign(url);
        notification.close();
      };
    }
  } catch (err) {
    console.error('Error displaying native browser notification:', err);
  }
}
