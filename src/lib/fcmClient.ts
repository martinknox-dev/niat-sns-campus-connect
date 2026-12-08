// ==============================================================================
// Firebase Cloud Messaging (FCM) Client Service
// Manages device token registration, background SW sync, and foreground push
// ==============================================================================

import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import {
  getMessaging,
  getToken,
  onMessage,
  isSupported,
  type MessagePayload,
  type Messaging,
} from 'firebase/messaging';
import { createClient } from '@/lib/supabase/client';
import { playCampusSound } from '@/lib/soundEffects';
import { getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';

export type PushPreferencesMap = {
  notices: boolean;
  forms: boolean;
  events: boolean;
  opportunities: boolean;
  resources: boolean;
  teams: boolean;
  reports: boolean;
  push_enabled: boolean;
};

export const DEFAULT_PUSH_PREFERENCES: PushPreferencesMap = {
  notices: true,
  forms: true,
  events: true,
  opportunities: true,
  resources: true,
  teams: true,
  reports: true,
  push_enabled: true,
};

const PREF_STORAGE_KEYS: Record<keyof PushPreferencesMap, string> = {
  notices: 'campus_pref_notices',
  forms: 'campus_pref_forms',
  events: 'campus_pref_events',
  opportunities: 'campus_pref_opportunities',
  resources: 'campus_pref_resources',
  teams: 'campus_pref_teams',
  reports: 'campus_pref_reports',
  push_enabled: 'campus_pref_fcm_enabled',
};

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const lastSyncedByUser = new Map<string, number>();
const SYNC_COOLDOWN_MS = 60_000;

/**
 * Checks whether client-side Firebase environment variables are provided
 */
export function isFcmConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY
  );
}

function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === 'undefined' || !isFcmConfigured()) return null;
  return getApps().length ? getApp() : initializeApp(firebaseConfig as FirebaseOptions);
}

async function getFirebaseMessaging(): Promise<Messaging | null> {
  const supported = await isSupported();
  if (!supported) return null;

  const app = getFirebaseApp();
  if (!app) return null;

  return getMessaging(app);
}

export function readLocalPushPreferences(): PushPreferencesMap {
  if (typeof window === 'undefined') return { ...DEFAULT_PUSH_PREFERENCES };
  return {
    notices: localStorage.getItem(PREF_STORAGE_KEYS.notices) !== 'false',
    forms: localStorage.getItem(PREF_STORAGE_KEYS.forms) !== 'false',
    events: localStorage.getItem(PREF_STORAGE_KEYS.events) !== 'false',
    opportunities: localStorage.getItem(PREF_STORAGE_KEYS.opportunities) !== 'false',
    resources: localStorage.getItem(PREF_STORAGE_KEYS.resources) !== 'false',
    teams: localStorage.getItem(PREF_STORAGE_KEYS.teams) !== 'false',
    reports: localStorage.getItem(PREF_STORAGE_KEYS.reports) !== 'false',
    push_enabled: localStorage.getItem(PREF_STORAGE_KEYS.push_enabled) !== 'false',
  };
}

export function writeLocalPushPreferences(prefs: Partial<PushPreferencesMap>): void {
  if (typeof window === 'undefined') return;
  (Object.keys(prefs) as Array<keyof PushPreferencesMap>).forEach((key) => {
    const val = prefs[key];
    if (typeof val === 'boolean') {
      localStorage.setItem(PREF_STORAGE_KEYS[key], String(val));
    }
  });
  window.dispatchEvent(new Event('campus-notification-prefs-changed'));
}

/**
 * Hydrates category preferences from Supabase without overwriting this browser's local opt-out
 */
export async function loadPushPreferencesFromProfile(
  userId: string
): Promise<PushPreferencesMap> {
  const local = readLocalPushPreferences();
  if (!userId) return local;

  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('notification_preferences')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data?.notification_preferences) {
      return local;
    }

    const raw =
      typeof data.notification_preferences === 'object' &&
      !Array.isArray(data.notification_preferences)
        ? (data.notification_preferences as Record<string, unknown>)
        : {};

    const merged: PushPreferencesMap = {
      notices: raw.notices !== false,
      forms: raw.forms !== false,
      events: raw.events !== false,
      opportunities: raw.opportunities !== false,
      resources: raw.resources !== false,
      teams: raw.teams !== false,
      reports: raw.reports !== false,
      // Keep device opt-out scoped strictly to this browser when explicitly disabled
      push_enabled: local.push_enabled && raw.push_enabled !== false,
    };

    writeLocalPushPreferences({
      notices: merged.notices,
      forms: merged.forms,
      events: merged.events,
      opportunities: merged.opportunities,
      resources: merged.resources,
      teams: merged.teams,
      reports: merged.reports,
    });
    return merged;
  } catch {
    return local;
  }
}

/**
 * Persists notification category preferences to both localStorage and Supabase profile
 */
export async function syncPushPreferencesToProfile(
  userId: string | undefined,
  updates: Partial<PushPreferencesMap>
): Promise<void> {
  writeLocalPushPreferences(updates);
  if (!userId) return;

  try {
    const merged = { ...readLocalPushPreferences(), ...updates };
    const supabase = createClient();
    await supabase
      .from('profiles')
      .update({ notification_preferences: merged })
      .eq('id', userId)
      .select('id');
  } catch {
    // Non-blocking: local preferences are already saved
  }
}

async function saveTokenForUser(userId: string, token: string): Promise<{ error?: string }> {
  const supabase = createClient();
  const isMobile = /mobile|android|iphone|ipad/i.test(navigator.userAgent);
  const deviceType = isMobile ? 'mobile' : 'desktop';

  const { error: rpcError } = await supabase.rpc('upsert_my_fcm_token', {
    p_token: token,
    p_device_type: deviceType,
    p_user_agent: navigator.userAgent,
  });

  if (!rpcError) {
    return {};
  }

  const { error: dbError } = await supabase.from('user_fcm_tokens').upsert(
    {
      user_id: userId,
      token,
      device_type: deviceType,
      user_agent: navigator.userAgent,
      last_used_at: new Date().toISOString(),
    },
    { onConflict: 'token' }
  );

  if (dbError) {
    return { error: dbError.message || 'Failed to save notification token on server.' };
  }
  return {};
}

async function registerServiceWorkerAndSaveToken(userId: string): Promise<{
  success: boolean;
  token?: string;
  error?: string;
}> {
  if (!('serviceWorker' in navigator)) {
    return { success: false, error: 'Service workers are not supported in this browser.' };
  }

  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
    scope: '/',
  });

  await registration.update().catch(() => {});
  await navigator.serviceWorker.ready;

  const messaging = await getFirebaseMessaging();
  if (!messaging) {
    return { success: false, error: 'Firebase Cloud Messaging is not supported on this browser.' };
  }

  const token = await getToken(messaging, {
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    return { success: false, error: 'Failed to retrieve FCM registration token.' };
  }

  const saveResult = await saveTokenForUser(userId, token);
  if (saveResult.error) {
    return { success: false, error: saveResult.error };
  }

  localStorage.setItem('campus_fcm_token', token);
  localStorage.setItem('campus_pref_browser_notifs', 'true');
  localStorage.removeItem('campus_push_never_ask');
  writeLocalPushPreferences({ push_enabled: true });

  return { success: true, token };
}

/**
 * Registers the Service Worker, requests notification permissions if needed,
 * and saves the FCM token to Supabase for the authenticated user.
 */
export async function subscribeToPushNotifications(userId: string): Promise<{
  success: boolean;
  token?: string;
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { success: false, error: 'Cannot run on server' };
  }

  if (!isFcmConfigured()) {
    return {
      success: false,
      error: 'Push notification service is temporarily unavailable.',
    };
  }

  if (!('Notification' in window)) {
    return {
      success: false,
      error: 'Browser notifications are not supported on this device.',
    };
  }

  try {
    let permission = Notification.permission;
    if (permission !== 'granted') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      return { success: false, error: 'Notification permission was denied in browser.' };
    }

    const result = await registerServiceWorkerAndSaveToken(userId);
    if (result.success) {
      await syncPushPreferencesToProfile(userId, { push_enabled: true });
    }
    return result;
  } catch (err: unknown) {
    console.error('Error subscribing to push notifications:', err);
    return { success: false, error: getErrorMessage(err, 'Unknown registration error') };
  }
}

/**
 * Silently syncs preferences & registers/refreshes the browser FCM token whenever
 * notification permission is already granted and this device has not opted out.
 */
export async function syncPushSubscriptionIfGranted(userId: string): Promise<void> {
  if (typeof window === 'undefined' || !userId) return;

  const now = Date.now();
  const lastRun = lastSyncedByUser.get(userId) || 0;
  if (now - lastRun < SYNC_COOLDOWN_MS) return;
  lastSyncedByUser.set(userId, now);

  await loadPushPreferencesFromProfile(userId);

  const localOptOut =
    localStorage.getItem('campus_pref_fcm_enabled') === 'false' ||
    localStorage.getItem('campus_pref_browser_notifs') === 'false';
  if (localOptOut) return;

  if (!isFcmConfigured() || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    await registerServiceWorkerAndSaveToken(userId);
  } catch (err) {
    console.warn('Background push sync skipped:', getErrorMessage(err));
  }
}

/**
 * Removes ONLY this device's FCM token from Supabase without disabling notifications on other devices.
 */
export async function unsubscribeFromPushNotifications(userId: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    const token = localStorage.getItem('campus_fcm_token');
    if (token) {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc('remove_my_fcm_token', { p_token: token });
      if (rpcError) {
        await supabase.from('user_fcm_tokens').delete().eq('token', token).eq('user_id', userId);
      }
    }

    localStorage.removeItem('campus_fcm_token');
    localStorage.setItem('campus_pref_browser_notifs', 'false');
    localStorage.setItem('campus_pref_fcm_enabled', 'false');
    return true;
  } catch (err) {
    console.error('Failed to unsubscribe from push notifications:', err);
    return false;
  }
}

/**
 * Initializes foreground listener so active tabs also handle messages gracefully
 */
export function initForegroundPushListener(onReceive?: (payload: MessagePayload) => void) {
  if (typeof window === 'undefined' || !isFcmConfigured()) return () => {};

  let unsubscribe = () => {};

  getFirebaseMessaging().then((messaging) => {
    if (!messaging) return;

    unsubscribe = onMessage(messaging, (payload) => {
      const cat = payload.data?.category as keyof PushPreferencesMap | undefined;
      if (cat && cat in PREF_STORAGE_KEYS && localStorage.getItem(PREF_STORAGE_KEYS[cat]) === 'false') {
        return;
      }

      const audioEnabled = localStorage.getItem('campus_pref_audio') !== 'false';
      playCampusSound('notice', audioEnabled);

      const title = payload.data?.title || payload.notification?.title || 'NIAT Campus Connect';
      const body = payload.data?.body || payload.notification?.body || 'New alert received.';
      const notificationMeta = payload.notification as
        | (NonNullable<MessagePayload['notification']> & { click_action?: string })
        | undefined;
      const url = payload.data?.url || notificationMeta?.click_action;
      const toastId = payload.data?.tag || undefined;

      toast.info(title, {
        id: toastId,
        description: body,
        action: url
          ? {
              label: 'Open',
              onClick: () => window.location.assign(url),
            }
          : undefined,
      });

      if (onReceive) {
        onReceive(payload);
      }
    });
  });

  return () => unsubscribe();
}
