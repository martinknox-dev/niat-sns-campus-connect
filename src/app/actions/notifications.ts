'use server';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import {
  sendFcmPushToTokens,
  sendFcmPushToUser,
  isFirebaseAdminConfigured,
} from '@/lib/fcmServer';

export async function sendTestPushNotification(clientToken?: string): Promise<{
  success: boolean;
  message: string;
  delivered?: number;
}> {
  try {
    const cookieStore = cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, message: 'You must be logged in to send a test notification.' };
    }

    if (!isFirebaseAdminConfigured()) {
      return {
        success: false,
        message: 'Push notification service credentials are not configured on the server.',
      };
    }

    // 1. If client provided the token currently in their browser localStorage
    if (clientToken && clientToken.trim()) {
      const token = clientToken.trim();

      // Ensure token is attached to this user in database (bypasses any sync delays)
      await supabase.from('user_fcm_tokens').upsert(
        {
          user_id: user.id,
          token,
          device_type: 'web',
          last_used_at: new Date().toISOString(),
        },
        { onConflict: 'token' }
      );

      const result = await sendFcmPushToTokens([token], {
        title: 'NIAT Campus Connect',
        body: 'Push notifications are successfully active on this device! 🔔',
        url: '/',
        tag: 'test-push',
      });

      if (!result.success || result.delivered === 0) {
        return {
          success: false,
          message: result.error || 'Failed to deliver push notification to this device.',
        };
      }

      return {
        success: true,
        message: 'Push notification sent to this device successfully! 🔔',
        delivered: result.delivered,
      };
    }

    // 2. Otherwise dispatch to all tokens registered for the user using authenticated Supabase client
    const result = await sendFcmPushToUser(
      user.id,
      {
        title: 'NIAT Campus Connect',
        body: 'Push notifications are successfully active on your account! 🔔',
        url: '/',
        tag: 'test-push',
      },
      supabase
    );

    if (!result.success) {
      return {
        success: false,
        message: result.error || 'Failed to deliver push notification.',
      };
    }

    if (result.delivered === 0) {
      return {
        success: false,
        message:
          'No active devices registered for this account. Please enable push notifications on this device first.',
      };
    }

    return {
      success: true,
      message: `Test notification sent to ${result.delivered} device(s)!`,
      delivered: result.delivered,
    };
  } catch (err: any) {
    console.error('sendTestPushNotification error:', err);
    return { success: false, message: err?.message || 'An unexpected error occurred.' };
  }
}
