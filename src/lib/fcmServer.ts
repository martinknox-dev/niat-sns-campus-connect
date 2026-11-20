// ==============================================================================
// Firebase Cloud Messaging (FCM) Server Dispatcher
// Dispatches Web Push messages to user devices using Firebase Admin SDK
// ==============================================================================

import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getMessaging, type MulticastMessage } from 'firebase-admin/messaging';
import { createClient } from '@supabase/supabase-js';

export interface FcmNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  data?: Record<string, string>;
}

/**
 * Checks if Firebase Admin server credentials are configured in environment
 */
export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  );
}

/**
 * Lazily initialize Firebase Admin instance
 */
function getFirebaseAdmin(): App | null {
  if (!isFirebaseAdminConfigured()) {
    return null;
  }

  const apps = getApps();
  if (apps.length > 0) {
    return apps[0]!;
  }

  try {
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    return initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID!,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
        privateKey,
      }),
    });
  } catch (err) {
    console.error('Failed to initialize Firebase Admin SDK:', err);
    return null;
  }
}

/**
 * Server-side Supabase client for reading tokens and cleaning invalid ones
 */
function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, key);
}

/**
 * Send a push notification to all registered devices of a specific user
 */
export async function sendFcmPushToUser(
  userId: string,
  payload: FcmNotificationPayload
): Promise<{ success: boolean; delivered: number; failed: number }> {
  const firebaseApp = getFirebaseAdmin();
  if (!firebaseApp) {
    return { success: false, delivered: 0, failed: 0 };
  }

  const supabase = getSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from('user_fcm_tokens')
    .select('token')
    .eq('user_id', userId);

  if (error || !rows || rows.length === 0) {
    return { success: true, delivered: 0, failed: 0 };
  }

  const tokens = rows.map((r: { token: string }) => r.token);
  return sendFcmPushToTokens(tokens, payload);
}

/**
 * Send push notifications to a list of device tokens
 */
export async function sendFcmPushToTokens(
  tokens: string[],
  payload: FcmNotificationPayload
): Promise<{ success: boolean; delivered: number; failed: number }> {
  const firebaseApp = getFirebaseAdmin();
  if (!firebaseApp || tokens.length === 0) {
    return { success: false, delivered: 0, failed: 0 };
  }

  const messaging = getMessaging(firebaseApp);
  const targetUrl = payload.url || '/';

  const message: MulticastMessage = {
    tokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    webpush: {
      notification: {
        title: payload.title,
        body: payload.body,
        icon: payload.icon || '/icons/icon-192x192.png',
        badge: '/icons/icon-192x192.png',
        tag: payload.tag,
      },
      fcmOptions: {
        link: targetUrl,
      },
    },
    data: {
      url: targetUrl,
      ...(payload.data || {}),
    },
  };

  try {
    const response = await messaging.sendEachForMulticast(message);
    let delivered = 0;
    let failed = 0;
    const tokensToRemove: string[] = [];

    response.responses.forEach((resp: any, idx: number) => {
      if (resp.success) {
        delivered++;
      } else {
        failed++;
        const errorCode = resp.error?.code;
        if (
          errorCode === 'messaging/registration-token-not-registered' ||
          errorCode === 'messaging/invalid-registration-token'
        ) {
          tokensToRemove.push(tokens[idx]);
        }
      }
    });

    // Cleanup expired tokens from database
    if (tokensToRemove.length > 0) {
      const supabase = getSupabaseAdmin();
      await supabase.from('user_fcm_tokens').delete().in('token', tokensToRemove);
    }

    return { success: true, delivered, failed };
  } catch (err) {
    console.error('Error dispatching multicast FCM push:', err);
    return { success: false, delivered: 0, failed: tokens.length };
  }
}
