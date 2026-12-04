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

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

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

/**
 * Safely get or initialize Firebase app
 */
function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === 'undefined' || !isFcmConfigured()) return null;
  return getApps().length ? getApp() : initializeApp(firebaseConfig as FirebaseOptions);
}

/**
 * Safely get Firebase Messaging instance
 */
async function getFirebaseMessaging(): Promise<Messaging | null> {
  const supported = await isSupported();
  if (!supported) return null;

  const app = getFirebaseApp();
  if (!app) return null;

  return getMessaging(app);
}

/**
 * Registers the Service Worker, requests notification permissions,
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

  try {
    // 1. Request Browser Notification Permission
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { success: false, error: 'Notification permission was denied in browser.' };
    }

    // 2. Register Service Worker with config params
    if (!('serviceWorker' in navigator)) {
      return { success: false, error: 'Service workers are not supported in this browser.' };
    }

    const swParams = new URLSearchParams({
      apiKey: firebaseConfig.apiKey || '',
      authDomain: firebaseConfig.authDomain || '',
      projectId: firebaseConfig.projectId || '',
      storageBucket: firebaseConfig.storageBucket || '',
      messagingSenderId: firebaseConfig.messagingSenderId || '',
      appId: firebaseConfig.appId || '',
    });

    const registration = await navigator.serviceWorker.register(
      `/firebase-messaging-sw.js?${swParams.toString()}`,
      { scope: '/' }
    );

    await registration.update().catch(() => {});
    await navigator.serviceWorker.ready;

    // 3. Obtain Messaging instance and FCM registration token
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

    // 4. Save token to Supabase
    const supabase = createClient();
    const isMobile = /mobile|android|iphone|ipad/i.test(navigator.userAgent);

    const { error: dbError } = await supabase.from('user_fcm_tokens').upsert(
      {
        user_id: userId,
        token,
        device_type: isMobile ? 'mobile' : 'desktop',
        user_agent: navigator.userAgent,
        last_used_at: new Date().toISOString(),
      },
      { onConflict: 'token' }
    );

    if (dbError) {
      console.error('Error saving FCM token to Supabase:', dbError);
      return {
        success: false,
        error: dbError.message || 'Failed to save notification token on server.',
      };
    }

    localStorage.setItem('campus_fcm_token', token);
    localStorage.setItem('campus_pref_fcm_enabled', 'true');

    return { success: true, token };
  } catch (err: unknown) {
    console.error('Error subscribing to push notifications:', err);
    return { success: false, error: getErrorMessage(err, 'Unknown registration error') };
  }
}

/**
 * Removes the device FCM token from Supabase
 */
export async function unsubscribeFromPushNotifications(userId: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    const token = localStorage.getItem('campus_fcm_token');
    if (token) {
      const supabase = createClient();
      await supabase.from('user_fcm_tokens').delete().eq('token', token).eq('user_id', userId);
    }

    localStorage.removeItem('campus_fcm_token');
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
      if (localStorage.getItem('campus_pref_browser_notifs') === 'false') {
        return;
      }

      const categoryPrefKey: Record<string, string> = {
        notices: 'campus_pref_notices',
        forms: 'campus_pref_forms',
        events: 'campus_pref_events',
        opportunities: 'campus_pref_opportunities',
      };
      const cat = payload.data?.category;
      if (cat && categoryPrefKey[cat] && localStorage.getItem(categoryPrefKey[cat]) === 'false') {
        return;
      }

      const audioEnabled = localStorage.getItem('campus_pref_audio') !== 'false';
      playCampusSound('notice', audioEnabled);

      const title = payload.notification?.title || payload.data?.title || 'NIAT Campus Connect';
      const body = payload.notification?.body || payload.data?.body || 'New alert received.';
      const notificationMeta = payload.notification as
        | (NonNullable<MessagePayload['notification']> & { click_action?: string })
        | undefined;
      const url = payload.data?.url || notificationMeta?.click_action;

      toast.info(title, {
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
