'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Sliders,
  Bell,
  Smartphone,
  Laptop,
  Tablet,
  Sun,
  Moon,
  Monitor,
  CheckCircle2,
  Trash2,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Volume2,
  VolumeX,
  Layers,
  Sparkles,
  AlertCircle,
  Database,
  Calendar,
  Loader2,
  Send,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import {
  fetchUserDevices,
  revokeDevice,
  revokeAllOtherDevices,
  parseUserAgent,
} from '@/lib/deviceTracker';
import type { UserDeviceRow } from '@/types/database.types';
import { formatRelativeTime } from '@/lib/dateUtils';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import { playCampusSound, type CampusSoundType } from '@/lib/soundEffects';
import {
  requestBrowserNotificationPermission,
  getBrowserNotificationPermission,
  isBrowserNotificationSupported,
  showBrowserNotification,
  type NotificationPermissionState,
} from '@/lib/notificationService';
import {
  isFcmConfigured,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
} from '@/lib/fcmClient';
import { sendTestPushNotification } from '@/app/actions/notifications';

export type SettingsTab = 'general' | 'notifications' | 'devices';

interface SettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
  onDevicesCountChange?: (count: number) => void;
}

export function SettingsDialog({
  isOpen,
  onClose,
  initialTab = 'general',
  onDevicesCountChange,
}: SettingsDialogProps) {
  const { user, authUser } = useAuth();
  const userId = user?.id || authUser?.id || '';

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Sync initial tab whenever dialog opens
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // --------------------------------------------------------------------------
  // TAB 1: GENERAL & THEME PREFERENCES
  // --------------------------------------------------------------------------
  const [currentTheme, setCurrentTheme] = useState<'system' | 'dark' | 'light'>('system');
  const [feedDensity, setFeedDensity] = useState<'comfortable' | 'compact'>('comfortable');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storedTheme = (localStorage.getItem('theme') as 'system' | 'dark' | 'light') || 'system';
    setCurrentTheme(storedTheme);

    const storedDensity = (localStorage.getItem('campus_feed_density') as 'comfortable' | 'compact') || 'comfortable';
    setFeedDensity(storedDensity);
  }, [isOpen]);

  const handleSetTheme = (theme: 'system' | 'dark' | 'light') => {
    setCurrentTheme(theme);
    localStorage.setItem('theme', theme);

    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      toast.success('Dark theme activated');
    } else if (theme === 'light') {
      document.documentElement.classList.remove('dark');
      toast.success('Light theme activated');
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      toast.success('System theme matched');
    }
  };

  const handleSetDensity = (density: 'comfortable' | 'compact') => {
    setFeedDensity(density);
    localStorage.setItem('campus_feed_density', density);
    toast.success(`Feed layout set to ${density}`);
  };

  const handleClearCache = () => {
    try {
      localStorage.removeItem('campus_seen_events_count');
      localStorage.removeItem('campus_seen_reports_count');
      localStorage.removeItem('campus_seen_opportunities');
      localStorage.removeItem('campus_seen_clubs');
      localStorage.removeItem('campus_seen_vault');
      localStorage.removeItem('campus_seen_teams');
      toast.success('Local application badges and view caches refreshed!');
    } catch {
      toast.error('Failed to clear application cache');
    }
  };

  // --------------------------------------------------------------------------
  // TAB 2: NOTIFICATION PREFERENCES
  // --------------------------------------------------------------------------
  const [prefAudio, setPrefAudio] = useState(true);
  const [prefNotices, setPrefNotices] = useState(true);
  const [prefForms, setPrefForms] = useState(true);
  const [prefEvents, setPrefEvents] = useState(true);
  const [prefOpportunities, setPrefOpportunities] = useState(true);
  const [prefBrowserNotifs, setPrefBrowserNotifs] = useState(true);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermissionState>('default');

  // FCM Background Push States
  const [hasFcmConfig, setHasFcmConfig] = useState(false);
  const [isFcmSubscribed, setIsFcmSubscribed] = useState(false);
  const [isSubscribingFcm, setIsSubscribingFcm] = useState(false);
  const [isSendingTestFcm, setIsSendingTestFcm] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setPrefAudio(localStorage.getItem('campus_pref_audio') !== 'false');
    setPrefNotices(localStorage.getItem('campus_pref_notices') !== 'false');
    setPrefForms(localStorage.getItem('campus_pref_forms') !== 'false');
    setPrefEvents(localStorage.getItem('campus_pref_events') !== 'false');
    setPrefOpportunities(localStorage.getItem('campus_pref_opportunities') !== 'false');
    setPrefBrowserNotifs(localStorage.getItem('campus_pref_browser_notifs') !== 'false');
    setBrowserPermission(getBrowserNotificationPermission());

    const isConfigured = isFcmConfigured();
    setHasFcmConfig(isConfigured);
    const hasToken = Boolean(localStorage.getItem('campus_fcm_token'));
    setIsFcmSubscribed(hasToken);
  }, [isOpen]);

  const togglePref = (
    key: string,
    currentVal: boolean,
    setter: (v: boolean) => void,
    label: string,
    soundSample?: CampusSoundType
  ) => {
    const next = !currentVal;
    setter(next);
    localStorage.setItem(key, String(next));
    if (next && soundSample) {
      playCampusSound(soundSample, key === 'campus_pref_audio');
    }
    toast.success(`${label} ${next ? 'enabled' : 'disabled'}`);
  };

  const handleRequestBrowserPermission = async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    if (perm === 'granted') {
      toast.success('Desktop and background notifications enabled!');
      showBrowserNotification({
        title: 'NIAT Campus Connect',
        body: 'Realtime desktop notifications are now active.',
      });
      playCampusSound('success', true);
    } else if (perm === 'denied') {
      toast.error('Notification permission was blocked in browser settings.');
    }
  };

  const handleSubscribeFcm = async () => {
    if (!userId) {
      toast.error('You must be logged in to subscribe to push notifications.');
      return;
    }
    setIsSubscribingFcm(true);
    const res = await subscribeToPushNotifications(userId);
    setIsSubscribingFcm(false);

    if (res.success) {
      setIsFcmSubscribed(true);
      playCampusSound('success', true);
      toast.success('Device registered for Firebase Cloud Messaging push alerts!');
    } else {
      toast.error(res.error || 'Failed to subscribe to push notifications.');
    }
  };

  const handleUnsubscribeFcm = async () => {
    if (!userId) return;
    setIsSubscribingFcm(true);
    const success = await unsubscribeFromPushNotifications(userId);
    setIsSubscribingFcm(false);

    if (success) {
      setIsFcmSubscribed(false);
      toast.info('Device unsubscribed from background push alerts.');
    } else {
      toast.error('Failed to unsubscribe.');
    }
  };

  const handleSendTestFcm = async () => {
    setIsSendingTestFcm(true);
    try {
      const res = await sendTestPushNotification();
      if (res.success) {
        toast.success(res.message);
        playCampusSound('notice', true);
      } else {
        toast.error(res.message);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to send test push notification.');
    } finally {
      setIsSendingTestFcm(false);
    }
  };

  // --------------------------------------------------------------------------
  // TAB 3: LINKED DEVICES
  // --------------------------------------------------------------------------
  const [devices, setDevices] = useState<UserDeviceRow[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [revokingDevice, setRevokingDevice] = useState<UserDeviceRow | null>(null);
  const [isRevokeAllOpen, setIsRevokeAllOpen] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);

  const currentDeviceId = typeof window !== 'undefined' ? parseUserAgent().deviceId : '';

  const loadDevices = useCallback(async () => {
    if (!userId) return;
    setDevicesLoading(true);
    const list = await fetchUserDevices(userId);
    setDevices(list);
    setDevicesLoading(false);
    if (onDevicesCountChange) {
      onDevicesCountChange(list.length || 1);
    }
  }, [userId, onDevicesCountChange]);

  useEffect(() => {
    if (isOpen && activeTab === 'devices') {
      loadDevices();
    }
  }, [isOpen, activeTab, loadDevices]);

  const handleConfirmRevoke = async () => {
    if (!revokingDevice) return;
    setIsRevoking(true);
    const success = await revokeDevice(revokingDevice.id);
    setIsRevoking(false);
    if (success) {
      toast.success(`Session for "${revokingDevice.device_name}" terminated.`);
      setRevokingDevice(null);
      loadDevices();
    } else {
      toast.error('Failed to revoke device session.');
    }
  };

  const handleConfirmRevokeAll = async () => {
    if (!userId || !currentDeviceId) return;
    setIsRevoking(true);
    const success = await revokeAllOtherDevices(userId, currentDeviceId);
    setIsRevoking(false);
    if (success) {
      toast.success('All other device sessions have been terminated.');
      setIsRevokeAllOpen(false);
      loadDevices();
    } else {
      toast.error('Failed to terminate sessions.');
    }
  };

  const getDeviceIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'mobile':
        return <Smartphone className="w-5 h-5 text-primary" />;
      case 'tablet':
        return <Tablet className="w-5 h-5 text-primary" />;
      default:
        return <Laptop className="w-5 h-5 text-primary" />;
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-3xl w-full p-0 overflow-hidden bg-surface-container-lowest border border-outline-variant/60 rounded-3xl shadow-2xl">
          {/* Header */}
          <DialogHeader className="p-6 pb-4 border-b border-surface-container">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold font-sans text-on-surface">
                  Settings &amp; Preferences
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant font-sans">
                  Manage display theme, notifications, and authenticated linked devices
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Modal Body with Sidebar Tabs */}
          <div className="flex flex-col md:flex-row min-h-[460px]">
            {/* Sidebar Tab List */}
            <div className="w-full md:w-60 p-4 border-b md:border-b-0 md:border-r border-surface-container bg-surface-container-low/40 space-y-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('general')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-sans text-sm font-medium transition-colors ${
                  activeTab === 'general'
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <Sliders className="w-4 h-4 shrink-0" />
                <span>General &amp; Theme</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-sans text-sm font-medium transition-colors ${
                  activeTab === 'notifications'
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <Bell className="w-4 h-4 shrink-0" />
                <span>Notifications</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('devices')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-sans text-sm font-medium transition-colors ${
                  activeTab === 'devices'
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span className="truncate">Linked Devices</span>
                </div>
                <span
                  className={`font-mono text-xs px-2 py-0.5 rounded-full font-semibold ${
                    activeTab === 'devices'
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-container text-secondary'
                  }`}
                >
                  {devices.length || 1}
                </span>
              </button>
            </div>

            {/* Tab Content Panel */}
            <div className="flex-1 p-6 pr-4 overflow-y-auto max-h-[550px]">
              {/* TAB 1: GENERAL & THEME */}
              {activeTab === 'general' && (
                <div className="space-y-6">
                  {/* Theme Section */}
                  <div className="space-y-3">
                    <label className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                      Appearance Theme
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => handleSetTheme('system')}
                        className={`flex flex-col items-center justify-center p-3.5 rounded-2xl border transition-all text-center ${
                          currentTheme === 'system'
                            ? 'border-primary bg-primary/5 text-primary ring-2 ring-primary/20'
                            : 'border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        }`}
                      >
                        <Monitor className="w-6 h-6 mb-2" />
                        <span className="text-xs font-semibold">System</span>
                        <span className="text-[10px] text-on-surface-variant/80 mt-0.5">Auto-Detect</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSetTheme('light')}
                        className={`flex flex-col items-center justify-center p-3.5 rounded-2xl border transition-all text-center ${
                          currentTheme === 'light'
                            ? 'border-primary bg-primary/5 text-primary ring-2 ring-primary/20'
                            : 'border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        }`}
                      >
                        <Sun className="w-6 h-6 mb-2 text-amber-500" />
                        <span className="text-xs font-semibold">Light</span>
                        <span className="text-[10px] text-on-surface-variant/80 mt-0.5">Day Mode</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSetTheme('dark')}
                        className={`flex flex-col items-center justify-center p-3.5 rounded-2xl border transition-all text-center ${
                          currentTheme === 'dark'
                            ? 'border-primary bg-primary/5 text-primary ring-2 ring-primary/20'
                            : 'border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        }`}
                      >
                        <Moon className="w-6 h-6 mb-2 text-indigo-400" />
                        <span className="text-xs font-semibold">Dark</span>
                        <span className="text-[10px] text-on-surface-variant/80 mt-0.5">Night Mode</span>
                      </button>
                    </div>
                  </div>

                  {/* Feed Density */}
                  <div className="space-y-3 pt-4 border-t border-surface-container">
                    <label className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                      Feed Card Density
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleSetDensity('comfortable')}
                        className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                          feedDensity === 'comfortable'
                            ? 'border-primary bg-primary/5 text-primary'
                            : 'border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        }`}
                      >
                        <div className="text-left">
                          <span className="text-xs font-semibold block">Comfortable</span>
                          <span className="text-[10px] text-on-surface-variant">Full card details and actions</span>
                        </div>
                        {feedDensity === 'comfortable' && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSetDensity('compact')}
                        className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                          feedDensity === 'compact'
                            ? 'border-primary bg-primary/5 text-primary'
                            : 'border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        }`}
                      >
                        <div className="text-left">
                          <span className="text-xs font-semibold block">Compact</span>
                          <span className="text-[10px] text-on-surface-variant">Dense list with minimal padding</span>
                        </div>
                        {feedDensity === 'compact' && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                      </button>
                    </div>
                  </div>

                  {/* Storage & Cache Management */}
                  <div className="space-y-3 pt-4 border-t border-surface-container">
                    <label className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                      Storage &amp; Application Cache
                    </label>
                    <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-on-surface block">Refresh Badges &amp; Storage</span>
                        <span className="text-[11px] text-on-surface-variant block mt-0.5">
                          Clears local notification badges, dismissed alerts, and cached listings.
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleClearCache}
                        className="rounded-xl border-outline-variant/80 hover:bg-surface-container text-xs shrink-0"
                      >
                        <Database className="w-3.5 h-3.5 mr-1.5" />
                        Clear Cache
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: NOTIFICATIONS */}
              {activeTab === 'notifications' && (
                <div className="space-y-4">
                  <div className="space-y-3">
                    <span className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                      Notification Channels &amp; Sounds
                    </span>

                    {/* Audio Cues */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                          {prefAudio ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-on-surface block">In-App Audio Cues</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Harmonic chimes on circulars, event passes, and form deadlines
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            playCampusSound('notice', true);
                            toast.success('Auditory chime test successful!');
                          }}
                          className="h-7 px-2.5 rounded-lg text-[11px] bg-surface-container-low hover:bg-surface-container text-on-surface gap-1"
                        >
                          <Volume2 className="w-3 h-3 text-primary" />
                          <span>Test</span>
                        </Button>
                        <input
                          type="checkbox"
                          checked={prefAudio}
                          onChange={() => togglePref('campus_pref_audio', prefAudio, setPrefAudio, 'Audio cues', 'success')}
                          className="w-5 h-5 accent-primary rounded cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Circulars */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-600">
                          <Layers className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Campus Circular Alerts</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Alerts when official council directives and advisories are posted
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefNotices}
                        onChange={() => togglePref('campus_pref_notices', prefNotices, setPrefNotices, 'Circular alerts', 'notice')}
                        className="w-5 h-5 accent-primary rounded cursor-pointer"
                      />
                    </div>

                    {/* Form Deadlines */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-600">
                          <AlertCircle className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Compliance &amp; Form Deadlines</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Urgent deadline countdown reminders for pending forms
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefForms}
                        onChange={() => togglePref('campus_pref_forms', prefForms, setPrefForms, 'Form reminders', 'form')}
                        className="w-5 h-5 accent-primary rounded cursor-pointer"
                      />
                    </div>

                    {/* Campus Events & Digital Passes */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600">
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Campus Events &amp; Passes</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Realtime alerts when new club events and digital passes open
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefEvents}
                        onChange={() => togglePref('campus_pref_events', prefEvents, setPrefEvents, 'Event alerts', 'event')}
                        className="w-5 h-5 accent-primary rounded cursor-pointer"
                      />
                    </div>

                    {/* Hackathons & Opportunities */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-600">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Hackathons &amp; Opportunities</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Notifications for campus opportunities and squad recruitments
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefOpportunities}
                        onChange={() => togglePref('campus_pref_opportunities', prefOpportunities, setPrefOpportunities, 'Opportunity alerts', 'opportunity')}
                        className="w-5 h-5 accent-primary rounded cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Browser & Desktop Push Alerts */}
                  <div className="space-y-3 pt-4 border-t border-surface-container">
                    <span className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                      Desktop &amp; Background Notifications
                    </span>
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4 flex-wrap">
                      <div className="min-w-0 max-w-sm">
                        <span className="text-xs font-semibold text-on-surface block">Native Browser Alerts</span>
                        <span className="text-[11px] text-on-surface-variant block mt-0.5">
                          Receive notifications on your device even when the browser tab is minimized or in the background.
                        </span>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-md font-semibold bg-surface-container text-on-surface-variant">
                            Status: {browserPermission}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {browserPermission === 'granted' ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                showBrowserNotification({
                                  title: 'NIAT Campus Connect',
                                  body: 'Desktop notifications are active and working!',
                                });
                                playCampusSound('notice', true);
                                toast.success('Sent test desktop notification');
                              }}
                              className="h-8 px-2.5 rounded-xl text-xs"
                            >
                              Send Test Alert
                            </Button>
                            <input
                              type="checkbox"
                              checked={prefBrowserNotifs}
                              onChange={() => togglePref('campus_pref_browser_notifs', prefBrowserNotifs, setPrefBrowserNotifs, 'Browser alerts')}
                              className="w-5 h-5 accent-primary rounded cursor-pointer"
                            />
                          </>
                        ) : browserPermission === 'denied' ? (
                          <span className="text-[11px] text-rose-600 font-medium">
                            Blocked in browser settings
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={handleRequestBrowserPermission}
                            className="bg-primary text-on-primary hover:bg-primary/90 h-8 px-3 rounded-xl text-xs font-medium"
                          >
                            Enable Desktop Alerts
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Firebase Cloud Messaging (Web Push) */}
                  <div className="space-y-3 pt-4 border-t border-surface-container">
                    <div className="flex items-center justify-between">
                      <span className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                        Firebase Cloud Messaging (FCM Push)
                      </span>
                      <span
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full font-semibold ${
                          hasFcmConfig
                            ? isFcmSubscribed
                              ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                              : 'bg-blue-100 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                            : 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {hasFcmConfig
                          ? isFcmSubscribed
                            ? 'Device Subscribed'
                            : 'Ready to Subscribe'
                          : 'Awaiting .env Config'}
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-3">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="min-w-0 max-w-sm">
                          <span className="text-xs font-semibold text-on-surface block">
                            Background Web Push Alerts
                          </span>
                          <span className="text-[11px] text-on-surface-variant block mt-0.5">
                            Delivers urgent circulars, pass updates, and form deadlines even when this website or browser is completely closed.
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {hasFcmConfig ? (
                            isFcmSubscribed ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={handleSendTestFcm}
                                  disabled={isSendingTestFcm}
                                  className="h-8 px-2.5 rounded-xl text-xs gap-1.5"
                                >
                                  {isSendingTestFcm ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Send className="w-3.5 h-3.5 text-primary" />
                                  )}
                                  <span>Test Push</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={handleUnsubscribeFcm}
                                  disabled={isSubscribingFcm}
                                  className="h-8 px-2.5 rounded-xl text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                                >
                                  Unsubscribe
                                </Button>
                              </>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                onClick={handleSubscribeFcm}
                                disabled={isSubscribingFcm}
                                className="bg-primary text-on-primary hover:bg-primary/90 h-8 px-3 rounded-xl text-xs font-medium gap-1.5"
                              >
                                {isSubscribingFcm ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Bell className="w-3.5 h-3.5" />
                                )}
                                <span>Enable FCM Push</span>
                              </Button>
                            )
                          ) : (
                            <span className="text-[11px] text-amber-700 dark:text-amber-300 font-mono">
                              Add NEXT_PUBLIC_FIREBASE_* in .env.local
                            </span>
                          )}
                        </div>
                      </div>

                      {hasFcmConfig && isFcmSubscribed && (
                        <div className="pt-2 border-t border-surface-container flex items-center justify-between text-[10px] font-mono text-on-surface-variant">
                          <span>Service Worker: /firebase-messaging-sw.js</span>
                          <span className="text-emerald-600 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            Active on this device
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: LINKED DEVICES */}
              {activeTab === 'devices' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                        Active Authenticated Sessions
                      </span>
                      <span className="text-[11px] text-on-surface-variant block mt-0.5">
                        Devices currently signed into this campus account
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={loadDevices}
                      disabled={devicesLoading}
                      className="rounded-xl h-8 px-2.5 text-xs text-on-surface-variant"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 mr-1 ${devicesLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </Button>
                  </div>

                  {devicesLoading && devices.length === 0 ? (
                    <div className="py-12 text-center text-on-surface-variant text-xs">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                      Loading active devices...
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {devices.map((dev) => {
                        const isCurrentDevice = dev.id === currentDeviceId || dev.is_current;
                        return (
                          <div
                            key={dev.id}
                            className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                              isCurrentDevice
                                ? 'bg-primary/5 border-primary/40 shadow-xs'
                                : 'bg-surface-container-lowest border-outline-variant/60 hover:bg-surface-container'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                                {getDeviceIcon(dev.device_type)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-sans text-xs font-semibold text-on-surface truncate">
                                    {dev.device_name}
                                  </span>
                                  {isCurrentDevice && (
                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-bold shrink-0">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                      This Device
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-[11px] text-on-surface-variant block mt-0.5">
                                  {isCurrentDevice
                                    ? 'Active right now'
                                    : `Last active ${formatRelativeTime(dev.last_active_at)}`}
                                </span>
                              </div>
                            </div>

                            {!isCurrentDevice && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setRevokingDevice(dev)}
                                className="rounded-xl h-8 px-2.5 text-xs text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                              >
                                <LogOut className="w-3.5 h-3.5 mr-1" />
                                Revoke
                              </Button>
                            )}
                          </div>
                        );
                      })}

                      {devices.length === 0 && (
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container text-center text-xs text-on-surface-variant">
                          <Smartphone className="w-8 h-8 mx-auto mb-1.5 text-outline" />
                          <span>No secondary devices registered.</span>
                        </div>
                      )}

                      {devices.length > 1 && (
                        <div className="pt-3 border-t border-surface-container flex justify-end">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => setIsRevokeAllOpen(true)}
                            className="rounded-xl text-xs font-semibold"
                          >
                            <LogOut className="w-3.5 h-3.5 mr-1.5" />
                            Log Out All Other Devices
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Revoke Single Device Dialog */}
      <ConfirmDeleteDialog
        isOpen={Boolean(revokingDevice)}
        onClose={() => setRevokingDevice(null)}
        onConfirm={handleConfirmRevoke}
        title="Revoke Device Session?"
        description={
          revokingDevice ? (
            <span>
              Are you sure you want to terminate the session for{' '}
              <strong className="text-on-surface">{revokingDevice.device_name}</strong>? That
              device will immediately be logged out.
            </span>
          ) : undefined
        }
        confirmLabel="Terminate Session"
        isLoading={isRevoking}
      />

      {/* Revoke All Other Devices Dialog */}
      <ConfirmDeleteDialog
        isOpen={isRevokeAllOpen}
        onClose={() => setIsRevokeAllOpen(false)}
        onConfirm={handleConfirmRevokeAll}
        title="Sign Out All Other Devices?"
        description="This will instantly revoke every active session except for this current device. You will need to log back in on your other devices."
        confirmLabel="Revoke All Others"
        isLoading={isRevoking}
      />
    </>
  );
}
