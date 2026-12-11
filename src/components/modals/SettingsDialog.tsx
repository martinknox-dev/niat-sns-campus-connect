'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { applyThemeClass, type ThemeMode } from '@/lib/theme';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  Sliders,
  Bell,
  Smartphone,
  Laptop,
  Tablet,
  Sun,
  Moon,
  Monitor,
  RefreshCw,
  LogOut,
  Volume2,
  VolumeX,
  Layers,
  Briefcase,
  AlertCircle,
  Database,
  Calendar,
  Loader2,
  Send,
  UserCog,
  Users,
  Flag,
  Archive,
  Sparkles,
} from 'lucide-react';
import { AccountSettingsTab } from './AccountSettingsTab';
import { LoadingFeedSettingsTab } from './LoadingFeedSettingsTab';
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
  showBrowserNotification,
  type NotificationPermissionState,
} from '@/lib/notificationService';
import {
  isFcmConfigured,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
  loadPushPreferencesFromProfile,
  syncPushPreferencesToProfile,
  type PushPreferencesMap,
} from '@/lib/fcmClient';
import { sendTestPushNotification } from '@/app/actions/notifications';
import {
  SPOTLIGHT_DECK_UPDATED_EVENT,
  getAvailableSpotlightCategories,
  getSpotlightUserPreferences,
  saveSpotlightUserPreferences,
  type SpotlightUserPreferences,
} from '@/lib/loadingSpotlight';

export type SettingsTab = 'account' | 'general' | 'notifications' | 'devices' | 'loading-feed';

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
  const { user, authUser, isDeveloper, hasPermission } = useAuth();
  const userId = user?.id || authUser?.id || '';
  const canManageLoadingFeed =
    isDeveloper || hasPermission('action.loading_tips.manage');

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
  const [currentTheme, setCurrentTheme] = useState<ThemeMode>('system');
  const [spotlightPrefs, setSpotlightPrefs] = useState<SpotlightUserPreferences>({
    enabled: true,
    hoverToPause: true,
    disabledCategories: [],
  });
  const [spotlightCategories, setSpotlightCategories] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storedTheme = (localStorage.getItem('theme') as ThemeMode) || 'system';
    setCurrentTheme(storedTheme);
    setSpotlightPrefs(getSpotlightUserPreferences());
    setSpotlightCategories(getAvailableSpotlightCategories());

    const handleDeckUpdate = () => {
      setSpotlightCategories(getAvailableSpotlightCategories());
    };
    window.addEventListener(SPOTLIGHT_DECK_UPDATED_EVENT, handleDeckUpdate);
    return () => window.removeEventListener(SPOTLIGHT_DECK_UPDATED_EVENT, handleDeckUpdate);
  }, [isOpen]);

  const handleToggleSpotlightEnabled = (enabled: boolean) => {
    const next: SpotlightUserPreferences = {
      ...spotlightPrefs,
      enabled,
    };
    setSpotlightPrefs(next);
    saveSpotlightUserPreferences(next);
    toast.success(enabled ? 'Loading quotes & tips enabled' : 'Loading quotes & tips hidden');
  };

  const handleToggleHoverToPause = (hoverToPause: boolean) => {
    const next: SpotlightUserPreferences = {
      ...spotlightPrefs,
      hoverToPause,
    };
    setSpotlightPrefs(next);
    saveSpotlightUserPreferences(next);
    toast.success(hoverToPause ? 'Hover to pause enabled' : 'Hover to pause disabled');
  };

  const handleToggleSpotlightCategory = (category: string) => {
    const key = category.trim().toLowerCase();
    const disabledSet = new Set(spotlightPrefs.disabledCategories);
    const isCurrentlyEnabled = !disabledSet.has(key);

    if (isCurrentlyEnabled) {
      const enabledCount = spotlightCategories.filter(
        (cat) => !disabledSet.has(cat.trim().toLowerCase())
      ).length;
      if (enabledCount <= 1) {
        toast.info('Keep at least one category selected, or turn off the toggle above.');
        return;
      }
      disabledSet.add(key);
    } else {
      disabledSet.delete(key);
    }

    const next: SpotlightUserPreferences = {
      ...spotlightPrefs,
      disabledCategories: Array.from(disabledSet),
    };
    setSpotlightPrefs(next);
    saveSpotlightUserPreferences(next);
  };

  const handleEnableAllSpotlightCategories = () => {
    const next: SpotlightUserPreferences = {
      ...spotlightPrefs,
      disabledCategories: [],
    };
    setSpotlightPrefs(next);
    saveSpotlightUserPreferences(next);
    toast.success('All loading quote categories enabled');
  };

  const handleSetTheme = (theme: ThemeMode) => {
    setCurrentTheme(theme);
    applyThemeClass(theme);

    if (theme === 'dark') {
      toast.success('Dark theme activated');
    } else if (theme === 'light') {
      toast.success('Light theme activated');
    } else {
      toast.success('System theme matched');
    }
  };

  const handleClearCache = () => {
    try {
      localStorage.removeItem('campus_seen_events_count');
      localStorage.removeItem('campus_seen_reports_count');
      localStorage.removeItem('campus_seen_resources');
      localStorage.removeItem('campus_seen_media');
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
  const [prefResources, setPrefResources] = useState(true);
  const [prefTeams, setPrefTeams] = useState(true);
  const [prefReports, setPrefReports] = useState(true);
  const [prefBrowserNotifs, setPrefBrowserNotifs] = useState(true);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermissionState>('default');

  // FCM & Push Notification States
  const [hasFcmConfig, setHasFcmConfig] = useState(false);
  const [isFcmSubscribed, setIsFcmSubscribed] = useState(false);
  const [isSubscribingPush, setIsSubscribingPush] = useState(false);
  const [isSendingTestPush, setIsSendingTestPush] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setPrefAudio(localStorage.getItem('campus_pref_audio') !== 'false');
    setPrefNotices(localStorage.getItem('campus_pref_notices') !== 'false');
    setPrefForms(localStorage.getItem('campus_pref_forms') !== 'false');
    setPrefEvents(localStorage.getItem('campus_pref_events') !== 'false');
    setPrefOpportunities(localStorage.getItem('campus_pref_opportunities') !== 'false');
    setPrefResources(localStorage.getItem('campus_pref_resources') !== 'false');
    setPrefTeams(localStorage.getItem('campus_pref_teams') !== 'false');
    setPrefReports(localStorage.getItem('campus_pref_reports') !== 'false');
    setPrefBrowserNotifs(localStorage.getItem('campus_pref_browser_notifs') !== 'false');
    setBrowserPermission(getBrowserNotificationPermission());

    const isConfigured = isFcmConfigured();
    setHasFcmConfig(isConfigured);
    const hasToken = Boolean(localStorage.getItem('campus_fcm_token'));
    setIsFcmSubscribed(hasToken);

    if (isOpen && userId) {
      loadPushPreferencesFromProfile(userId).then((prefs) => {
        setPrefNotices(prefs.notices);
        setPrefForms(prefs.forms);
        setPrefEvents(prefs.events);
        setPrefOpportunities(prefs.opportunities);
        setPrefResources(prefs.resources);
        setPrefTeams(prefs.teams);
        setPrefReports(prefs.reports);
      });
    }
  }, [isOpen, userId]);

  const togglePref = (
    key: string,
    currentVal: boolean,
    setter: (v: boolean) => void,
    label: string,
    soundSample?: CampusSoundType,
    serverCategory?: keyof PushPreferencesMap
  ) => {
    const next = !currentVal;
    setter(next);
    localStorage.setItem(key, String(next));
    if (serverCategory) {
      void syncPushPreferencesToProfile(userId, { [serverCategory]: next });
    }
    if (next && soundSample) {
      playCampusSound(soundSample, key === 'campus_pref_audio');
    }
    toast.success(`${label} ${next ? 'enabled' : 'disabled'}`);
  };

  const handleEnablePush = async () => {
    if (!userId) {
      toast.error('You must be logged in to enable notifications.');
      return;
    }
    setIsSubscribingPush(true);
    try {
      const perm = await requestBrowserNotificationPermission();
      setBrowserPermission(perm);

      if (perm === 'denied') {
        toast.error('Notification permission was blocked in browser settings.');
        return;
      }

      if (perm !== 'granted') {
        return;
      }

      localStorage.setItem('campus_pref_browser_notifs', 'true');
      setPrefBrowserNotifs(true);

      // Attempt background push subscription via FCM
      let fcmRegistered = false;
      if (hasFcmConfig) {
        const res = await subscribeToPushNotifications(userId);
        if (res.success) {
          fcmRegistered = true;
          setIsFcmSubscribed(true);
        } else {
          setIsFcmSubscribed(false);
          if (res.error) {
            toast.warning(`Browser permission allowed, but push registration failed: ${res.error}`);
          }
        }
      }

      playCampusSound('success', true);
      if (fcmRegistered || !hasFcmConfig) {
        toast.success('Push notifications are now active on this device!');
      }
      showBrowserNotification({
        title: 'NIAT Campus Connect',
        body: 'Push notifications are successfully active on this device. 🔔',
      });
    } catch (err: unknown) {
      console.error('Failed to enable push notifications:', err);
      toast.error('Could not enable push notifications.');
    } finally {
      setIsSubscribingPush(false);
    }
  };

  const handleDisablePush = async () => {
    setIsSubscribingPush(true);
    try {
      if (userId) {
        await unsubscribeFromPushNotifications(userId);
      }
      setIsFcmSubscribed(false);
      localStorage.setItem('campus_pref_browser_notifs', 'false');
      setPrefBrowserNotifs(false);
      toast.info('Push notifications turned off on this device.');
    } catch (err: unknown) {
      console.error('Failed to disable push:', err);
    } finally {
      setIsSubscribingPush(false);
    }
  };

  const handleSendTestPush = async () => {
    setIsSendingTestPush(true);
    try {
      const clientToken =
        typeof window !== 'undefined' ? localStorage.getItem('campus_fcm_token') || undefined : undefined;
      const res = await sendTestPushNotification(clientToken);

      if (res.success) {
        toast.success(res.message);
        playCampusSound('notice', true);
      } else {
        toast.error(res.message || 'Failed to deliver push notification.');
      }
    } catch {
      toast.error('Failed to send test push notification.');
    } finally {
      setIsSendingTestPush(false);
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
    if (isOpen) {
      loadDevices();
    }
  }, [isOpen, loadDevices]);

  const handleConfirmRevoke = async () => {
    if (!revokingDevice || revokingDevice.id === currentDeviceId) return;
    setIsRevoking(true);
    const success = await revokeDevice(revokingDevice.id);
    setIsRevoking(false);
    if (success) {
      toast.success(`Access revoked for "${revokingDevice.device_name}".`);
      setRevokingDevice(null);
      loadDevices();
    } else {
      toast.error('Failed to revoke device access.');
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
        <DialogContent className="max-w-4xl w-[95vw] max-h-[92dvh] flex flex-col p-0 overflow-hidden bg-surface-container-lowest border border-outline-variant/60 rounded-2xl sm:rounded-3xl shadow-2xl">
          {/* Header */}
          <DialogHeader className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-surface-container shrink-0 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold font-sans text-on-surface">
                  Settings &amp; Preferences
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant font-sans">
                  Manage your account, notifications, theme, and devices.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Modal Body with Sidebar Tabs */}
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {/* Sidebar Tab List */}
            <div className="w-full md:w-60 p-3 sm:p-4 border-b md:border-b-0 md:border-r border-surface-container bg-surface-container-low/40 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-visible shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-sans text-sm font-medium transition-colors shrink-0 ${
                  activeTab === 'account'
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <UserCog className="w-4 h-4 shrink-0" />
                <span>Account Settings</span>
              </button>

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
                {devices.length > 1 && (
                  <span
                    className={`font-mono text-xs px-2 py-0.5 rounded-full font-semibold ${
                      activeTab === 'devices'
                        ? 'bg-white/20 text-white'
                        : 'bg-surface-container text-secondary'
                    }`}
                  >
                    {devices.length}
                  </span>
                )}
              </button>

              {canManageLoadingFeed && (
                <button
                  type="button"
                  onClick={() => setActiveTab('loading-feed')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-sans text-sm font-medium transition-colors shrink-0 ${
                    activeTab === 'loading-feed'
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Loading Spotlight</span>
                </button>
              )}
            </div>

            {/* Tab Content Panel */}
            <div className="flex-1 p-4 sm:p-6 overflow-y-auto">
              {/* TAB 0: ACCOUNT SETTINGS */}
              {activeTab === 'account' && (
                <AccountSettingsTab onCloseDialog={onClose} />
              )}

              {/* TAB: LOADING SPOTLIGHT (AUTHORIZED ROLES) */}
              {activeTab === 'loading-feed' && canManageLoadingFeed && (
                <LoadingFeedSettingsTab />
              )}

              {/* TAB 1: GENERAL & THEME */}
              {activeTab === 'general' && (
                <div className="space-y-6">
                  {/* Theme Section */}
                  <div className="space-y-3">
                    <label className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                      Appearance Theme
                    </label>
                    <div className="grid grid-cols-3 gap-2 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => handleSetTheme('system')}
                        className={`flex flex-col items-center justify-center p-2.5 sm:p-3.5 rounded-2xl border transition-all text-center ${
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

                  {/* Loading Quotes & Tips (Personal User Preferences) */}
                  <div className="space-y-3 pt-4 border-t border-surface-container">
                    <label className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                      Loading Quotes &amp; Tips
                    </label>
                    <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container space-y-3.5">
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-on-surface block">
                            Show quotes &amp; tips while loading
                          </span>
                          <span className="text-[11px] text-on-surface-variant block mt-0.5">
                            Display curated quotes, tech tips, advice, or news during initial loads and sign-in.
                          </span>
                        </div>
                        <Switch
                          checked={spotlightPrefs.enabled}
                          onCheckedChange={handleToggleSpotlightEnabled}
                          aria-label="Toggle loading quotes and tips"
                        />
                      </div>

                      {spotlightPrefs.enabled && (
                        <>
                          <div className="pt-3 border-t border-surface-container-high/70 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-on-surface block">
                                Hover quote to pause
                              </span>
                              <span className="text-[11px] text-on-surface-variant block mt-0.5">
                                Pause page loading and hide the progress bar while hovering over a quote.
                              </span>
                            </div>
                            <Switch
                              checked={spotlightPrefs.hoverToPause}
                              onCheckedChange={handleToggleHoverToPause}
                              aria-label="Toggle hover quote to pause"
                            />
                          </div>

                          {spotlightCategories.length > 0 && (
                            <div className="pt-3 border-t border-surface-container-high/70 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-on-surface-variant">
                                  Choose what to show
                                </span>
                                {spotlightPrefs.disabledCategories.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleEnableAllSpotlightCategories}
                                    className="text-[11px] font-semibold text-primary hover:underline"
                                  >
                                    Select all
                                  </button>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {spotlightCategories.map((cat) => {
                                  const checked = !spotlightPrefs.disabledCategories.includes(
                                    cat.trim().toLowerCase()
                                  );
                                  return (
                                    <label
                                      key={cat}
                                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 text-xs text-on-surface cursor-pointer select-none hover:border-primary/40 transition-colors"
                                    >
                                      <Checkbox
                                        checked={checked}
                                        onCheckedChange={() => handleToggleSpotlightCategory(cat)}
                                      />
                                      <span>{cat}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </>
                      )}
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
                            Play sounds for new alerts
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
                            toast.success('Notification sound check played.');
                          }}
                          className="h-7 px-2.5 rounded-lg text-[11px] bg-surface-container-low hover:bg-surface-container text-on-surface gap-1"
                        >
                          <Volume2 className="w-3 h-3 text-primary" />
                          <span>Test</span>
                        </Button>
                        <Checkbox
                          checked={prefAudio}
                          onCheckedChange={() => togglePref('campus_pref_audio', prefAudio, setPrefAudio, 'Audio cues', 'success')}
                          aria-label="Toggle audio cues"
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
                            New circulars and advisories
                          </span>
                        </div>
                      </div>
                      <Checkbox
                        checked={prefNotices}
                        onCheckedChange={() => togglePref('campus_pref_notices', prefNotices, setPrefNotices, 'Circular alerts', 'notice', 'notices')}
                        aria-label="Toggle campus circular alerts"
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
                            Deadlines for pending forms
                          </span>
                        </div>
                      </div>
                      <Checkbox
                        checked={prefForms}
                        onCheckedChange={() => togglePref('campus_pref_forms', prefForms, setPrefForms, 'Form reminders', 'form', 'forms')}
                        aria-label="Toggle compliance and form deadlines"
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
                            New campus events and passes
                          </span>
                        </div>
                      </div>
                      <Checkbox
                        checked={prefEvents}
                        onCheckedChange={() => togglePref('campus_pref_events', prefEvents, setPrefEvents, 'Event alerts', 'event', 'events')}
                        aria-label="Toggle campus events and passes alerts"
                      />
                    </div>

                    {/* Hackathons & Opportunities */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-600">
                          <Briefcase className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Hackathons &amp; Opportunities</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            New internships, hackathons, and team posts
                          </span>
                        </div>
                      </div>
                      <Checkbox
                        checked={prefOpportunities}
                        onCheckedChange={() => togglePref('campus_pref_opportunities', prefOpportunities, setPrefOpportunities, 'Opportunity alerts', 'opportunity', 'opportunities')}
                        aria-label="Toggle hackathons and opportunities alerts"
                      />
                    </div>

                    {/* Vault, Resources & Media */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-600">
                          <Archive className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Vault, Resources &amp; Media</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Showcase projects, study materials, and media drops
                          </span>
                        </div>
                      </div>
                      <Checkbox
                        checked={prefResources}
                        onCheckedChange={() => togglePref('campus_pref_resources', prefResources, setPrefResources, 'Vault and resource alerts', 'notice', 'resources')}
                        aria-label="Toggle vault, resources, and media alerts"
                      />
                    </div>

                    {/* Team Finder & Invites */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                          <Users className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Team Finder &amp; Invites</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Squad invitations, join requests, and status updates
                          </span>
                        </div>
                      </div>
                      <Checkbox
                        checked={prefTeams}
                        onCheckedChange={() => togglePref('campus_pref_teams', prefTeams, setPrefTeams, 'Team finder alerts', 'notice', 'teams')}
                        aria-label="Toggle team finder and squad invite alerts"
                      />
                    </div>

                    {/* Reports & Support */}
                    <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-teal-500/10 flex items-center justify-center text-teal-600">
                          <Flag className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-on-surface block">Issue Reports &amp; Support</span>
                          <span className="text-[11px] text-on-surface-variant block">
                            Report submissions and resolution updates
                          </span>
                        </div>
                      </div>
                      <Checkbox
                        checked={prefReports}
                        onCheckedChange={() => togglePref('campus_pref_reports', prefReports, setPrefReports, 'Report status alerts', 'notice', 'reports')}
                        aria-label="Toggle issue report updates"
                      />
                    </div>
                  </div>

                  {/* Push & Device Notifications */}
                  <div className="space-y-3 pt-4 border-t border-surface-container">
                    {(() => {
                      const isPushActive =
                        browserPermission === 'granted' &&
                        prefBrowserNotifs &&
                        (!hasFcmConfig || isFcmSubscribed);
                      const needsTokenSync =
                        browserPermission === 'granted' &&
                        prefBrowserNotifs &&
                        hasFcmConfig &&
                        !isFcmSubscribed;

                      return (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="block font-sans text-sm font-bold text-on-surface uppercase tracking-wider text-[11px]">
                              Push &amp; Device Notifications
                            </span>
                            {isPushActive ? (
                              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Active on this device
                              </span>
                            ) : browserPermission === 'denied' ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-semibold">
                                Blocked in Browser
                              </span>
                            ) : browserPermission === 'default' ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                                Permission Not Granted
                              </span>
                            ) : needsTokenSync ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-semibold">
                                Sync Required
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-semibold">
                                Turned Off
                              </span>
                            )}
                          </div>

                          <div className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 space-y-3.5">
                            <div className="flex items-start justify-between gap-4 flex-wrap">
                              <div className="min-w-0 max-w-sm">
                                <span className="text-xs font-semibold text-on-surface block">
                                  Instant Push Alerts
                                </span>
                                <span className="text-[11px] text-on-surface-variant block mt-0.5 leading-relaxed">
                                  {browserPermission === 'default'
                                    ? 'You have not granted browser notification permission on this device yet.'
                                    : 'Get alerts on this device even when the app is closed.'}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                {isPushActive ? (
                                  <>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={handleSendTestPush}
                                      disabled={isSendingTestPush}
                                      className="h-8 px-2.5 rounded-xl text-xs gap-1.5"
                                    >
                                      {isSendingTestPush ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Send className="w-3.5 h-3.5 text-primary" />
                                      )}
                                      <span>Send Test Alert</span>
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={handleDisablePush}
                                      disabled={isSubscribingPush}
                                      className="h-8 px-2.5 rounded-xl text-xs text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                                    >
                                      Turn Off
                                    </Button>
                                  </>
                                ) : browserPermission === 'denied' ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      toast.info(
                                        'Enable Notifications in your browser address bar site settings.'
                                      );
                                    }}
                                    className="h-8 px-3 rounded-xl text-xs text-rose-600 border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                                  >
                                    How to Unblock
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleEnablePush}
                                    disabled={isSubscribingPush}
                                    className="bg-primary text-on-primary hover:bg-primary/90 h-8 px-3.5 rounded-xl text-xs font-medium gap-1.5 shadow-xs"
                                  >
                                    {isSubscribingPush ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Bell className="w-3.5 h-3.5" />
                                    )}
                                    <span>{needsTokenSync ? 'Reconnect Device' : 'Enable Push Notifications'}</span>
                                  </Button>
                                )}
                              </div>
                            </div>

                            {browserPermission === 'default' && (
                              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                <span className="leading-relaxed">
                                  Browser permission is required before this device can receive background alerts.
                                </span>
                              </div>
                            )}

                            {browserPermission === 'denied' && (
                              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                <span className="leading-relaxed">
                                  Notifications are blocked in your browser. Allow notifications in site settings to enable push alerts.
                                </span>
                              </div>
                            )}
                          </div>
                        </>
                      );
                    })()}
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
                      {[...devices]
                        .sort((a, b) => {
                          if (a.id === currentDeviceId) return -1;
                          if (b.id === currentDeviceId) return 1;
                          return 0;
                        })
                        .map((dev) => {
                          const isCurrentDevice = Boolean(currentDeviceId && dev.id === currentDeviceId);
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
                                  Revoke Access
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

                      {devices.some((d) => d.id !== currentDeviceId) && (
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
        description="This logs out all other devices immediately."
        confirmLabel="Revoke All Others"
        isLoading={isRevoking}
      />
    </>
  );
}
