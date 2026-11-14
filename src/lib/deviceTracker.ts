import { createClient } from '@/lib/supabase/client';
import type { UserDeviceRow } from '@/types/database.types';

export interface DeviceInfo {
  deviceId: string;
  deviceName: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  browser: string;
  os: string;
}

export function parseUserAgent(): DeviceInfo {
  if (typeof window === 'undefined') {
    return {
      deviceId: 'server-device',
      deviceName: 'Unknown Device',
      deviceType: 'desktop',
      browser: 'Browser',
      os: 'Unknown OS',
    };
  }

  const ua = navigator.userAgent;

  // 1. Detect OS
  let os = 'Unknown OS';
  if (/Windows NT 10.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/iPhone/i.test(ua)) os = 'iOS (iPhone)';
  else if (/iPad/i.test(ua)) os = 'iPadOS';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Linux/i.test(ua)) os = 'Linux';

  // 2. Detect Browser
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium|Edg/i.test(ua)) browser = 'Google Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome|Chromium/i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Mozilla Firefox';
  else if (/Opera|OPR\//i.test(ua)) browser = 'Opera';

  // 3. Detect Device Type
  let deviceType: 'desktop' | 'mobile' | 'tablet' = 'desktop';
  if (/Tablet|iPad/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/Mobi|Android|iPhone/i.test(ua)) {
    deviceType = 'mobile';
  }

  // 4. Stable Device ID from localStorage
  let deviceId = localStorage.getItem('campus_device_id');
  if (!deviceId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deviceId)) {
    try {
      deviceId = crypto.randomUUID();
    } catch {
      deviceId = '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
        (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)
      );
    }
    localStorage.setItem('campus_device_id', deviceId);
  }

  // 5. Friendly Device Name
  const deviceName = `${os} • ${browser}`;

  return {
    deviceId,
    deviceName,
    deviceType,
    browser,
    os,
  };
}

export async function registerCurrentDevice(userId: string): Promise<UserDeviceRow | null> {
  if (!userId || typeof window === 'undefined') return null;

  try {
    const supabase = createClient();
    const info = parseUserAgent();

    // Check if device is already registered
    const { data: existing } = await supabase
      .from('user_devices')
      .select('*')
      .eq('id', info.deviceId)
      .maybeSingle();

    if (existing) {
      const { data, error } = await supabase
        .from('user_devices')
        .update({
          device_name: info.deviceName,
          device_type: info.deviceType,
          browser: info.browser,
          os: info.os,
          last_active_at: new Date().toISOString(),
          is_current: true,
        })
        .eq('id', info.deviceId)
        .select()
        .single();

      if (error) {
        console.error('Failed to update active device:', error);
        return null;
      }
      return data;
    }

    // Insert new device registration
    const { data, error } = await supabase
      .from('user_devices')
      .insert({
        id: info.deviceId,
        user_id: userId,
        device_name: info.deviceName,
        device_type: info.deviceType,
        browser: info.browser,
        os: info.os,
        ip_address: 'Current Session',
        is_current: true,
        last_active_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('Failed to register device:', error);
      return null;
    }
    return data;
  } catch (err) {
    console.error('Error registering device:', err);
    return null;
  }
}

export async function fetchUserDevices(userId: string): Promise<UserDeviceRow[]> {
  if (!userId) return [];
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('user_devices')
      .select('*')
      .eq('user_id', userId)
      .order('last_active_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Failed to fetch user devices:', err);
    return [];
  }
}

export async function revokeDevice(deviceId: string): Promise<boolean> {
  if (!deviceId) return false;
  try {
    const supabase = createClient();
    const { error } = await supabase
      .from('user_devices')
      .delete()
      .eq('id', deviceId);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to revoke device:', err);
    return false;
  }
}

export async function revokeAllOtherDevices(userId: string, currentDeviceId: string): Promise<boolean> {
  if (!userId || !currentDeviceId) return false;
  try {
    const supabase = createClient();
    const { error } = await supabase
      .from('user_devices')
      .delete()
      .eq('user_id', userId)
      .neq('id', currentDeviceId);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to revoke all other devices:', err);
    return false;
  }
}
