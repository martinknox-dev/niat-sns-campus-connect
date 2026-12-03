'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Bell,
  X,
  CheckCheck,
  Layers,
  FileCheck2,
  Calendar,
  ShieldAlert,
  Info,
  Clock,
} from 'lucide-react';

export interface InAppNotification {
  id: string;
  title: string;
  message: string;
  type: 'notice' | 'form' | 'event' | 'report' | 'system';
  timestamp: string;
  isRead: boolean;
  link: string;
}

interface NotificationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: InAppNotification[];
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
}

export function NotificationPanel({
  isOpen,
  onClose,
  notifications,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
}: NotificationPanelProps) {
  const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'forms' | 'events' | 'reports'>('all');

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (filterTab === 'unread') return !n.isRead;
      if (filterTab === 'forms') return n.type === 'form';
      if (filterTab === 'events') return n.type === 'event';
      if (filterTab === 'reports') return n.type === 'report';
      return true;
    });
  }, [notifications, filterTab]);

  if (!isOpen) return null;

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'notice':
        return <Layers className="w-4 h-4 text-primary" />;
      case 'form':
        return <FileCheck2 className="w-4 h-4 text-amber-500" />;
      case 'event':
        return <Calendar className="w-4 h-4 text-purple-500" />;
      case 'report':
        return <ShieldAlert className="w-4 h-4 text-rose-500" />;
      default:
        return <Info className="w-4 h-4 text-secondary" />;
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      {/* Dimmed backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
      />

      {/* Slide-out drawer panel */}
      <div className="relative w-full max-w-md bg-surface-container-lowest h-full shadow-2xl border-l border-surface-container flex flex-col z-10 animate-in slide-in-from-right duration-300 ease-out">
        {/* Panel Header */}
        <div className="p-4 border-b border-surface-container flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-sans text-sm font-semibold text-primary">
                  Notifications
                </h3>
                {unreadCount > 0 && (
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-error text-on-error">
                    {unreadCount} New
                  </span>
                )}
              </div>
              <p className="font-sans text-[11px] text-on-surface-variant">
                Campus circulars, deadlines &amp; activity updates
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onMarkAllAsRead}
                title="Mark all as read"
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
              >
                <CheckCheck className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Close notification panel"
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Chips Bar */}
        <div className="px-4 py-2 bg-surface-container-low border-b border-surface-container flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: 'All', count: notifications.length },
                { id: 'unread', label: 'Unread', count: unreadCount },
                ...(notifications.some((n) => n.type === 'form')
                  ? [{ id: 'forms', label: 'Forms', count: notifications.filter((n) => n.type === 'form').length }]
                  : []),
                ...(notifications.some((n) => n.type === 'event')
                  ? [{ id: 'events', label: 'Events', count: notifications.filter((n) => n.type === 'event').length }]
                  : []),
                ...(notifications.some((n) => n.type === 'report')
                  ? [{ id: 'reports', label: 'Reports', count: notifications.filter((n) => n.type === 'report').length }]
                  : []),
              ] as Array<{ id: 'all' | 'unread' | 'forms' | 'events' | 'reports'; label: string; count?: number }>
            ).map((tab) => {
              const isSelected = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-sans transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-primary text-on-primary font-semibold shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {notifications.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Clear all notifications"
              className="text-[11px] font-sans text-on-surface-variant hover:text-rose-600 transition-colors shrink-0"
            >
              Clear
            </button>
          )}
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto divide-y divide-surface-container p-2 space-y-1">
          {filteredNotifications.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface-variant">
                <Bell className="w-6 h-6 stroke-1" />
              </div>
              <p className="font-sans text-xs font-semibold text-primary">
                {filterTab === 'unread'
                  ? 'All caught up! Zero unread notifications.'
                  : 'No notifications in this queue.'}
              </p>
              <p className="font-sans text-[11px] text-on-surface-variant max-w-xs">
                You will receive updates here when new circulars are published, forms are assigned, or passes are verified.
              </p>
            </div>
          ) : (
            filteredNotifications.map((n) => (
              <Link
                key={n.id}
                href={n.link}
                onClick={() => {
                  onMarkAsRead(n.id);
                  onClose();
                }}
                className={`block p-3 rounded-xl transition-all relative ${
                  n.isRead
                    ? 'hover:bg-surface-container-low/70 opacity-80'
                    : 'bg-surface-container/60 hover:bg-surface-container border border-primary/10'
                }`}
              >
                {!n.isRead && (
                  <span className="absolute top-3.5 right-3 w-2 h-2 rounded-full bg-primary" />
                )}
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-surface-container flex items-center justify-center shrink-0 mt-0.5">
                    {getTypeIcon(n.type)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <h4 className="font-sans text-xs font-semibold text-primary leading-snug">
                      {n.title}
                    </h4>
                    <p className="font-sans text-[11px] text-on-surface-variant line-clamp-2">
                      {n.message}
                    </p>
                    <div className="flex items-center gap-1.5 pt-1 text-[10px] font-mono text-secondary">
                      <Clock className="w-3 h-3" />
                      <span>{n.timestamp}</span>
                    </div>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
