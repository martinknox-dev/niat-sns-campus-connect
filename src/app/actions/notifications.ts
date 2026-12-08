'use server';

import { z } from 'zod';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { getErrorMessage } from '@/lib/utils';
import {
  sendFcmPushToTokens,
  sendFcmPushToUser,
  isFirebaseAdminConfigured,
} from '@/lib/fcmServer';

export type NotificationPreferenceCategory =
  | 'notices'
  | 'forms'
  | 'events'
  | 'opportunities'
  | 'resources'
  | 'teams'
  | 'reports';

const campusPushSchema = z.object({
  category: z.enum(['notices', 'forms', 'events', 'opportunities', 'resources']),
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(400),
  url: z.string().trim().min(1).max(200).default('/'),
  targetSection: z.string().trim().optional().nullable(),
  targetClassIds: z.array(z.string().uuid()).optional().nullable(),
  tag: z.string().trim().optional(),
});

const targetedPushSchema = z.object({
  category: z.enum(['notices', 'opportunities', 'resources', 'teams', 'reports']),
  recipientUserIds: z.array(z.string().uuid()).max(200).optional(),
  notifyStaff: z.boolean().optional(),
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(400),
  url: z.string().trim().min(1).max(200).default('/'),
  tag: z.string().trim().optional(),
});

export type CampusPushDispatchInput = z.input<typeof campusPushSchema>;
export type TargetedPushDispatchInput = z.input<typeof targetedPushSchema>;

const PROFILE_PAGE_SIZE = 1000;
const TOKEN_IN_BATCH_SIZE = 150;

function isCategoryEnabledForUser(
  rawPrefs: unknown,
  category: NotificationPreferenceCategory
): boolean {
  if (!rawPrefs || typeof rawPrefs !== 'object' || Array.isArray(rawPrefs)) {
    return true;
  }
  const prefs = rawPrefs as Record<string, unknown>;
  if (prefs.push_enabled === false) return false;
  if (prefs[category] === false) return false;
  return true;
}

type AdminSupabaseClient = ReturnType<typeof createAdminClient>;

async function fetchPaginatedProfiles(
  admin: AdminSupabaseClient,
  options: {
    excludeUserId: string;
    normalizedSection?: string;
    targetClassIds?: string[] | null;
    staffOnly?: boolean;
    candidateIds?: string[];
  }
): Promise<{
  profiles: Array<{ id: string; notification_preferences?: unknown }>;
  error?: string;
}> {
  const results: Array<{ id: string; notification_preferences?: unknown }> = [];
  let includePrefs = true;
  let from = 0;

  while (true) {
    let query = admin
      .from('profiles')
      .select(includePrefs ? 'id, notification_preferences' : 'id')
      .neq('id', options.excludeUserId)
      .order('id', { ascending: true })
      .range(from, from + PROFILE_PAGE_SIZE - 1);

    if (options.staffOnly) {
      query = query.in('system_role', ['developer', 'faculty']);
    }
    if (options.candidateIds && options.candidateIds.length > 0) {
      query = query.in('id', options.candidateIds);
    }
    if (options.normalizedSection && options.normalizedSection !== 'ALL') {
      query = query.ilike('section', options.normalizedSection);
    }
    if (options.targetClassIds && options.targetClassIds.length > 0) {
      query = query.in('class_id', options.targetClassIds);
    }

    const { data, error } = await query;
    if (error) {
      if (error.code === '42703' && includePrefs) {
        // Fallback cleanly if notification_preferences column is missing
        includePrefs = false;
        from = 0;
        results.length = 0;
        continue;
      }
      return { profiles: [], error: error.message };
    }

    const rows = (data || []) as unknown as Array<{
      id: string;
      notification_preferences?: unknown;
    }>;
    results.push(...rows);

    if (rows.length < PROFILE_PAGE_SIZE) {
      break;
    }
    from += PROFILE_PAGE_SIZE;
  }

  return { profiles: results };
}

async function fetchTokensInBatches(
  admin: AdminSupabaseClient,
  userIds: string[]
): Promise<{ tokens: string[]; error?: string }> {
  if (userIds.length === 0) return { tokens: [] };

  const tokens: string[] = [];
  for (let i = 0; i < userIds.length; i += TOKEN_IN_BATCH_SIZE) {
    const idChunk = userIds.slice(i, i + TOKEN_IN_BATCH_SIZE);
    let from = 0;
    while (true) {
      const { data, error } = await admin
        .from('user_fcm_tokens')
        .select('token')
        .in('user_id', idChunk)
        .order('id', { ascending: true })
        .range(from, from + PROFILE_PAGE_SIZE - 1);

      if (error) {
        return { tokens: [], error: error.message };
      }

      const rows = data || [];
      for (const row of rows) {
        if (row.token) tokens.push(row.token);
      }

      if (rows.length < PROFILE_PAGE_SIZE) {
        break;
      }
      from += PROFILE_PAGE_SIZE;
    }
  }

  return { tokens: Array.from(new Set(tokens)) };
}

export async function sendTestPushNotification(clientToken?: string): Promise<{
  success: boolean;
  message: string;
  delivered?: number;
}> {
  try {
    const supabase = createClient();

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

    const admin = createAdminClient();

    if (clientToken && clientToken.trim()) {
      const token = clientToken.trim();

      const { error: upsertError } = await admin.from('user_fcm_tokens').upsert(
        {
          user_id: user.id,
          token,
          device_type: 'web',
          last_used_at: new Date().toISOString(),
        },
        { onConflict: 'token' }
      );

      if (upsertError) {
        console.error('Failed to register FCM token before test push:', upsertError);
        return {
          success: false,
          message: upsertError.message || 'Failed to register notification token on this device.',
        };
      }

      const result = await sendFcmPushToTokens([token], {
        title: 'NIAT Campus Connect',
        body: 'Push notifications are active on this device.',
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
        message: 'Push notification sent to this device successfully.',
        delivered: result.delivered,
      };
    }

    const result = await sendFcmPushToUser(
      user.id,
      {
        title: 'NIAT Campus Connect',
        body: 'Push notifications are active on your account.',
        url: '/',
        tag: 'test-push',
      },
      admin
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
      message: `Test notification sent to ${result.delivered} device(s).`,
      delivered: result.delivered,
    };
  } catch (err: unknown) {
    console.error('sendTestPushNotification error:', err);
    return { success: false, message: getErrorMessage(err) };
  }
}

export async function dispatchCampusPushNotification(
  rawInput: CampusPushDispatchInput
): Promise<{
  success: boolean;
  delivered: number;
  error?: string;
}> {
  try {
    if (!isFirebaseAdminConfigured()) {
      return {
        success: false,
        delivered: 0,
        error: 'Push notification service credentials are not configured on the server.',
      };
    }

    const parsed = campusPushSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        delivered: 0,
        error: parsed.error.issues[0]?.message || 'Invalid push notification payload.',
      };
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, delivered: 0, error: 'Authentication required.' };
    }

    const { data: guardRaw } = await supabase.rpc('get_route_guard_context');
    const guard = (guardRaw && typeof guardRaw === 'object' ? guardRaw : {}) as {
      system_role?: string | null;
      effective_permissions?: Record<string, unknown>;
    };
    const role = guard.system_role || '';
    const perms = guard.effective_permissions || {};
    const hasPerm = (k: string) =>
      perms[k] === true || perms[k] === 'true' || perms[k] === 'read_write';

    const categoryPermMap: Record<z.infer<typeof campusPushSchema>['category'], string[]> = {
      notices: ['action.notices.publish', 'action.advisories.manage', 'action.reviews.moderate'],
      forms: ['action.forms.manage'],
      events: ['action.events.manage'],
      opportunities: ['action.opportunities.manage', 'action.reviews.moderate'],
      resources: [
        'action.vault.manage',
        'action.resources.moderate',
        'action.media.season_toggle',
        'action.reviews.moderate',
        'page.resources',
      ],
    };

    const allowed =
      role === 'developer' ||
      role === 'faculty' ||
      categoryPermMap[parsed.data.category].some(hasPerm);

    if (!allowed) {
      return { success: false, delivered: 0, error: 'Permission denied for push dispatch.' };
    }

    const admin = createAdminClient();
    const { profiles, error: profileErr } = await fetchPaginatedProfiles(admin, {
      excludeUserId: user.id,
      normalizedSection: parsed.data.targetSection?.trim().toUpperCase(),
      targetClassIds:
        parsed.data.targetClassIds && parsed.data.targetClassIds.length > 0
          ? parsed.data.targetClassIds
          : null,
    });

    if (profileErr) {
      return { success: false, delivered: 0, error: profileErr };
    }

    const targetIds = profiles
      .filter((p) => isCategoryEnabledForUser(p.notification_preferences, parsed.data.category))
      .map((p) => p.id)
      .filter(Boolean);

    if (targetIds.length === 0) {
      return { success: true, delivered: 0 };
    }

    const { tokens, error: tokenErr } = await fetchTokensInBatches(admin, targetIds);
    if (tokenErr) {
      return { success: false, delivered: 0, error: tokenErr };
    }

    if (tokens.length === 0) {
      return { success: true, delivered: 0 };
    }

    const safeUrl = parsed.data.url.startsWith('/') ? parsed.data.url : '/';
    const result = await sendFcmPushToTokens(tokens, {
      title: parsed.data.title,
      body: parsed.data.body,
      url: safeUrl,
      tag: parsed.data.tag || `campus-${parsed.data.category}`,
      data: {
        category: parsed.data.category,
        url: safeUrl,
      },
    });

    return {
      success: result.success,
      delivered: result.delivered,
      error: result.error,
    };
  } catch (err: unknown) {
    console.error('dispatchCampusPushNotification error:', err);
    return {
      success: false,
      delivered: 0,
      error: getErrorMessage(err, 'Failed to dispatch campus push notifications.'),
    };
  }
}

export async function dispatchTargetedPushNotification(
  rawInput: TargetedPushDispatchInput
): Promise<{
  success: boolean;
  delivered: number;
  error?: string;
}> {
  try {
    if (!isFirebaseAdminConfigured()) {
      return {
        success: false,
        delivered: 0,
        error: 'Push notification service credentials are not configured on the server.',
      };
    }

    const parsed = targetedPushSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        delivered: 0,
        error: parsed.error.issues[0]?.message || 'Invalid targeted push payload.',
      };
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, delivered: 0, error: 'Authentication required.' };
    }

    const admin = createAdminClient();
    let targetProfiles: Array<{ id: string; notification_preferences?: unknown }> = [];

    if (parsed.data.notifyStaff) {
      const { profiles, error: staffErr } = await fetchPaginatedProfiles(admin, {
        excludeUserId: user.id,
        staffOnly: true,
      });
      if (staffErr) {
        return { success: false, delivered: 0, error: staffErr };
      }
      targetProfiles = profiles;
    } else {
      const candidateIds = Array.from(
        new Set((parsed.data.recipientUserIds || []).filter((id) => id !== user.id))
      );

      if (candidateIds.length === 0) {
        return { success: true, delivered: 0 };
      }

      if (parsed.data.category === 'reports') {
        const { data: guardRaw } = await supabase.rpc('get_route_guard_context');
        const guard = (guardRaw && typeof guardRaw === 'object' ? guardRaw : {}) as {
          system_role?: string | null;
          effective_permissions?: Record<string, unknown>;
        };
        const role = guard.system_role || '';
        const perms = guard.effective_permissions || {};
        const canResolveReports =
          role === 'developer' ||
          role === 'faculty' ||
          perms['action.reports.manage'] === true ||
          perms['action.reports.manage'] === 'read_write';

        if (!canResolveReports) {
          return { success: false, delivered: 0, error: 'Permission denied.' };
        }
      }

      const { profiles, error: rowsErr } = await fetchPaginatedProfiles(admin, {
        excludeUserId: user.id,
        candidateIds,
      });
      if (rowsErr) {
        return { success: false, delivered: 0, error: rowsErr };
      }
      targetProfiles = profiles;
    }

    const enabledIds = targetProfiles
      .filter((p) => isCategoryEnabledForUser(p.notification_preferences, parsed.data.category))
      .map((p) => p.id)
      .filter(Boolean);

    if (enabledIds.length === 0) {
      return { success: true, delivered: 0 };
    }

    const { tokens, error: tokenErr } = await fetchTokensInBatches(admin, enabledIds);
    if (tokenErr) {
      return { success: false, delivered: 0, error: tokenErr };
    }

    if (tokens.length === 0) {
      return { success: true, delivered: 0 };
    }

    const safeUrl = parsed.data.url.startsWith('/') ? parsed.data.url : '/';
    const result = await sendFcmPushToTokens(tokens, {
      title: parsed.data.title,
      body: parsed.data.body,
      url: safeUrl,
      tag: parsed.data.tag || `campus-${parsed.data.category}`,
      data: {
        category: parsed.data.category,
        url: safeUrl,
      },
    });

    return {
      success: result.success,
      delivered: result.delivered,
      error: result.error,
    };
  } catch (err: unknown) {
    console.error('dispatchTargetedPushNotification error:', err);
    return {
      success: false,
      delivered: 0,
      error: getErrorMessage(err, 'Failed to dispatch targeted push notifications.'),
    };
  }
}
