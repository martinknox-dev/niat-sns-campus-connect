// ==============================================================================
// Firebase Cloud Messaging (FCM) Server Dispatcher
// Dispatches Web Push messages to user devices using Firebase Admin SDK
// ==============================================================================

import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getMessaging, type MulticastMessage } from 'firebase-admin/messaging';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/server';
import { getErrorMessage } from '@/lib/utils';
import type { Database } from '@/types/database.types';

interface FcmNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  data?: Record<string, string>;
}

interface FcmSendResult {
  success: boolean;
  delivered: number;
  failed: number;
  error?: string;
}

/**
 * Checks if Firebase Admin server credentials are configured in environment
 */
export function isFirebaseAdminConfigured(): boolean {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  return Boolean(
    projectId &&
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
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    let privateKey = process.env.FIREBASE_PRIVATE_KEY || '';

    // Handle surrounding quotes from .env or Vercel
    if (
      (privateKey.startsWith('"') && privateKey.endsWith('"')) ||
      (privateKey.startsWith("'") && privateKey.endsWith("'"))
    ) {
      privateKey = privateKey.slice(1, -1);
    }
    // Convert escaped newlines into real newlines
    privateKey = privateKey.replace(/\\n/g, '\n');

    return initializeApp({
      credential: cert({
        projectId: projectId!,
        clientEmail: clientEmail!,
        privateKey,
      }),
    });
  } catch (err: unknown) {
    console.error('Failed to initialize Firebase Admin SDK:', getErrorMessage(err));
    return null;
  }
}

/**
 * Server-only FCM dispatcher relies on createAdminClient() (SUPABASE_SERVICE_ROLE_KEY)
 */

/**
 * Send a push notification to all registered devices of a specific user.
 * Supports passing an authenticated Supabase client to respect RLS when service role key is absent.
 */
export async function sendFcmPushToUser(
  userId: string,
  payload: FcmNotificationPayload,
  customSupabase?: SupabaseClient<Database>
): Promise<FcmSendResult> {
  const firebaseApp = getFirebaseAdmin();
  if (!firebaseApp) {
    return {
      success: false,
      delivered: 0,
      failed: 0,
      error: 'Firebase Admin credentials not initialized on server.',
    };
  }

  const supabase = customSupabase || createAdminClient();
  const { data: rows, error } = await supabase
    .from('user_fcm_tokens')
    .select('token')
    .eq('user_id', userId);

  if (error) {
    console.error('Error fetching user FCM tokens:', error);
    return {
      success: false,
      delivered: 0,
      failed: 0,
      error: error.message,
    };
  }

  if (!rows || rows.length === 0) {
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
): Promise<FcmSendResult> {
  const firebaseApp = getFirebaseAdmin();
  if (!firebaseApp || tokens.length === 0) {
    return {
      success: false,
      delivered: 0,
      failed: tokens.length,
      error: !firebaseApp
        ? 'Firebase Admin is not configured.'
        : 'No device tokens provided.',
    };
  }

  const messaging = getMessaging(firebaseApp);
  const targetUrl = payload.url || '/';
  const uniqueTokens = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
  const BATCH_SIZE = 500;

  let delivered = 0;
  let failed = 0;
  const tokensToRemove: string[] = [];
  let lastError = '';

  try {
    for (let i = 0; i < uniqueTokens.length; i += BATCH_SIZE) {
      const batch = uniqueTokens.slice(i, i + BATCH_SIZE);
      const message: MulticastMessage = {
        tokens: batch,
        webpush: {
          headers: {
            Urgency: 'high',
            TTL: '86400',
          },
          fcmOptions: {
            link: targetUrl,
          },
        },
        data: {
          title: payload.title,
          body: payload.body,
          icon: payload.icon || '/icons/icon-192x192.png',
          badge: '/icons/icon-192x192.png',
          ...(payload.tag ? { tag: payload.tag } : {}),
          url: targetUrl,
          ...(payload.data || {}),
        },
      };

      const response = await messaging.sendEachForMulticast(message);
      response.responses.forEach((resp, idx) => {
        if (resp.success) {
          delivered++;
        } else {
          failed++;
          const errorCode = resp.error?.code;
          const errorMessage = resp.error?.message;
          if (errorMessage) {
            lastError = `${errorCode ? `[${errorCode}] ` : ''}${errorMessage}`;
          }
          if (
            errorCode === 'messaging/registration-token-not-registered' ||
            errorCode === 'messaging/invalid-registration-token' ||
            errorCode === 'messaging/mismatched-sender-id' ||
            errorCode === 'messaging/third-party-auth-error'
          ) {
            tokensToRemove.push(batch[idx]);
          }
        }
      });
    }

    // Cleanup expired tokens from database in background
    if (tokensToRemove.length > 0) {
      try {
        const supabase = createAdminClient();
        await supabase.from('user_fcm_tokens').delete().in('token', tokensToRemove);
      } catch (cleanupErr) {
        console.error('Failed to cleanup expired FCM tokens:', cleanupErr);
      }
    }

    return {
      success: delivered > 0,
      delivered,
      failed,
      error: delivered === 0 && lastError ? lastError : undefined,
    };
  } catch (err: unknown) {
    console.error('Error dispatching multicast FCM push:', err);
    return {
      success: false,
      delivered,
      failed: uniqueTokens.length - delivered,
      error: getErrorMessage(err, 'Error communicating with Firebase Cloud Messaging.'),
    };
  }
}
