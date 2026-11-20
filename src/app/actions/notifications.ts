'use server';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { sendFcmPushToUser, isFirebaseAdminConfigured } from '@/lib/fcmServer';

export async function sendTestPushNotification(): Promise<{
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
        message:
          'Firebase Admin is not configured yet. Please add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY to .env.local',
      };
    }

    const result = await sendFcmPushToUser(user.id, {
      title: 'NIAT Campus Connect',
      body: 'Test background push notification received successfully! 🎉',
      url: '/',
      tag: 'test-push',
    });

    if (!result.success) {
      return { success: false, message: 'Failed to deliver push notification.' };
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
    return { success: false, message: err.message || 'An unexpected error occurred.' };
  }
}
